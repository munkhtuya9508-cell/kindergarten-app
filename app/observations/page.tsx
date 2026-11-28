"use client";

import React, { useState, useEffect } from "react";
import {
  Printer,
  Plus,
  Trash2,
  User,
  Calendar,
  Image as ImageIcon,
  Eye,
  FileText,
  X,
} from "lucide-react";
import { saveStorageData, getStorageData } from "@/lib/storage";

interface MediaItem {
  url: string;
  type: "image" | "video";
  name?: string;
}

interface ObservationItem {
  id: string | number;
  child: string;
  date: string;
  note: string;
  criteria?: string;
  mediaList?: MediaItem[];
}

export default function ObservationsPage() {
  const [children, setChildren] = useState<any[]>([]);
  const [observations, setObservations] = useState<ObservationItem[]>([]);

  // Хэвлэх болон шүүхэд зориулсан сонгосон хүүхэд
  const [selectedFilterChild, setSelectedFilterChild] = useState<string>("");

  // Шинэ ажиглалт нэмэх талбарууд
  const [childInput, setChildInput] = useState<string>("");
  const [dateInput, setDateInput] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [noteInput, setNoteInput] = useState<string>("");
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    async function loadData() {
      // Хүүхдийн жагсаалтыг унших
      const idbChildren = await getStorageData<any[]>("app_children", []);
      let localChildren: any[] = [];
      try {
        const raw = localStorage.getItem("app_children");
        if (raw) localChildren = JSON.parse(raw);
      } catch (e) {}

      const mergedChildren =
        idbChildren.length >= localChildren.length ? idbChildren : localChildren;

      mergedChildren.sort((a: any, b: any) => {
        const getFirstName = (name: string) => {
          const parts = name.trim().split(" ");
          return parts.length > 1 ? parts.slice(1).join(" ") : name;
        };
        return getFirstName(a.name).localeCompare(getFirstName(b.name), "mn");
      });
      setChildren(mergedChildren);

      if (mergedChildren.length > 0) {
        const defaultChild = `${mergedChildren[0].name} (${mergedChildren[0].group})`;
        setSelectedFilterChild(defaultChild);
        setChildInput(defaultChild);
      }

      // Ажиглалтын санг IndexedDB болон localStorage-ээс нэгтгэн унших
      const idbObs = await getStorageData<ObservationItem[]>("app_observations", []);
      let localObs: ObservationItem[] = [];
      try {
        const raw = localStorage.getItem("app_observations");
        if (raw) localObs = JSON.parse(raw);
      } catch (e) {}

      const obsMap = new Map<string, ObservationItem>();
      [...localObs, ...idbObs].forEach((item, idx) => {
        const key = item.id ? String(item.id) : `${item.child}_${item.date}_${item.note}_${idx}`;
        obsMap.set(key, item);
      });

      const sortedObs = Array.from(obsMap.values()).sort((a, b) =>
        (b.date || "").localeCompare(a.date || "")
      );
      setObservations(sortedObs);
    }
    loadData();
  }, []);

  // Зураг, бичлэг сонгох
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newItems: MediaItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      });
      const isVideo = file.type.startsWith("video/");
      newItems.push({
        url: base64,
        type: isVideo ? "video" : "image",
        name: file.name,
      });
    }
    setMediaList((prev) => [...prev, ...newItems]);
    e.target.value = "";
  };

  // Шинэ ажиглалт хадгалах
  const handleAddObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!childInput || !noteInput.trim()) {
      alert("Суралцагч болон ажиглалтын тэмдэглэлийг оруулна уу.");
      return;
    }

    try {
      setIsSaving(true);
      const newEntry: ObservationItem = {
        id: Date.now(),
        child: childInput,
        date: dateInput,
        note: noteInput.trim(),
        mediaList,
      };

      const updated = [newEntry, ...observations];
      setObservations(updated);
      await saveStorageData("app_observations", updated);

      // Жижиг өгөгдөлтэй үед localStorage-ийг мөн шинэчилж хадгалах
      try {
        localStorage.setItem("app_observations", JSON.stringify(updated));
      } catch (err) {
        // Санамж хэтэрвэл IndexedDB дээр аль хэдийн хадгалагдсан тул алдаа заахгүй
      }

      setNoteInput("");
      setMediaList([]);
      setSelectedFilterChild(childInput);
    } finally {
      setIsSaving(false);
    }
  };

  // Ажиглалт устгах
  const handleDelete = async (id: string | number) => {
    if (!confirm("Энэ ажиглалтын тэмдэглэлийг устгах уу?")) return;
    const updated = observations.filter((item) => item.id !== id);
    setObservations(updated);
    await saveStorageData("app_observations", updated);
    try {
      localStorage.setItem("app_observations", JSON.stringify(updated));
    } catch (e) {}
  };

  // Хүүхэд тус бүрээр хэвлэх үйлдэл
  const handlePrintChildObservations = () => {
    if (!selectedFilterChild) {
      alert("Хэвлэх суралцагчаа сонгоно уу.");
      return;
    }
    window.print();
  };

  // Сонгосон хүүхдийн ажиглалтын жагсаалт
  const selectedChildObj = children.find(
    (c) => `${c.name} (${c.group})` === selectedFilterChild
  );
  const baseName = selectedChildObj?.name;

  const filteredObservations = observations.filter((o) => {
    if (!selectedFilterChild) return true;
    const cleanRecord = (o.child || "").trim();
    if (cleanRecord === selectedFilterChild.trim()) return true;
    if (baseName && (cleanRecord === baseName.trim() || cleanRecord.startsWith(baseName.trim() + " "))) {
      return true;
    }
    return false;
  });

  const totalMediaCount = filteredObservations.reduce(
    (sum, item) => sum + (item.mediaList?.length || 0),
    0
  );

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Хэвлэх үед зөвхөн #printable-observation хэсгийг А4 дээр цэвэрхэн гаргах CSS */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-observation,
          #printable-observation * {
            visibility: visible;
          }
          #printable-observation {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* ДЭЭД ГАРЧИГ БА ХҮҮХЭД ТУС БҮРЭЭР ХЭВЛЭХ УДИРДЛАГА */}
      <div className="flex justify-between items-center flex-wrap gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            Ажиглалтын сан 👀
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            Суралцагч бүрийн ажиглалтын тэмдэглэл, зураг, бичлэгийг бүртгэх ба хүүхэд тус бүрээр хэвлэх
          </p>
        </div>

        {/* ХҮҮХЭД СОНГОХ БА ХЭВЛЭХ ТОВЧ */}
        <div className="flex items-center gap-2 flex-wrap bg-white p-2 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex items-center gap-1.5 px-2">
            <User size={15} className="text-pink-500" />
            <span className="text-xs font-semibold text-gray-500">Хүүхэд сонгох:</span>
          </div>

          <select
            value={selectedFilterChild}
            onChange={(e) => {
              setSelectedFilterChild(e.target.value);
              setChildInput(e.target.value);
            }}
            className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold text-pink-600 focus:outline-none bg-pink-50/40 cursor-pointer"
          >
            {children.map((c) => {
              const val = `${c.name} (${c.group})`;
              return (
                <option key={c.id} value={val}>
                  {val}
                </option>
              );
            })}
          </select>

          <button
            onClick={handlePrintChildObservations}
            className="bg-pink-500 hover:bg-pink-600 text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Printer size={15} /> Сонгосон хүүхдийн ажиглалтыг хэвлэх
          </button>
        </div>
      </div>

      {/* ШИНЭ АЖИГЛАЛТ НЭМЭХ МАЯГТ (Хэвлэх үед нуугдана) */}
      <form
        onSubmit={handleAddObservation}
        className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-4 print:hidden"
      >
        <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
          <Plus size={16} className="text-pink-500" /> Шинэ ажиглалт бүртгэх
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Суралцагч
            </label>
            <select
              value={childInput}
              onChange={(e) => {
                setChildInput(e.target.value);
                setSelectedFilterChild(e.target.value);
              }}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-800 focus:outline-none focus:border-pink-400"
            >
              {children.map((c) => {
                const val = `${c.name} (${c.group})`;
                return (
                  <option key={c.id} value={val}>
                    {val}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Ажигласан огноо
            </label>
            <div className="relative">
              <input
                type="date"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 focus:outline-none focus:border-pink-400"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">
            Ажиглалтын тэмдэглэл
          </label>
          <textarea
            rows={3}
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Хүүхдийн үйл ажиллагаа, яриа, бүтээл болон ахиц дэвшлийг дэлгэрэнгүй бичнэ үү..."
            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs text-gray-800 focus:outline-none focus:border-pink-400"
          />
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <label className="cursor-pointer bg-gray-50 hover:bg-gray-100 border border-dashed border-gray-300 px-3 py-2 rounded-xl text-xs font-semibold text-gray-600 flex items-center gap-2 transition">
            <ImageIcon size={15} className="text-pink-500" />
            Зураг / Бичлэг хавсаргах
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          <button
            type="submit"
            disabled={isSaving}
            className="bg-pink-500 hover:bg-pink-600 text-white text-xs font-bold px-5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            <Plus size={15} /> {isSaving ? "Хадгалж байна..." : "Ажиглалт хадгалах"}
          </button>
        </div>

        {mediaList.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-2">
            {mediaList.map((m, idx) => (
              <div
                key={idx}
                className="relative aspect-video rounded-lg border border-gray-200 overflow-hidden bg-black/5"
              >
                {m.type === "image" ? (
                  <img src={m.url} alt="preview" className="w-full h-full object-cover" />
                ) : (
                  <video src={m.url} className="w-full h-full object-cover" />
                )}
                <button
                  type="button"
                  onClick={() => setMediaList((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5 hover:bg-red-500"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* =========================================================================
          ХҮҮХЭД ТУС БҮРЭЭР ХЭВЛЭХ А4 ХУУДАС (#printable-observation)
         ========================================================================= */}
      <div
        id="printable-observation"
        className="bg-white p-8 rounded-2xl border border-gray-200 shadow-sm space-y-6"
      >
        {/* Хэвлэх хуудасны толгой мэдээлэл */}
        <div className="border-b-2 border-pink-500 pb-4 flex justify-between items-end flex-wrap gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-pink-600">
              Суралцагчийн хувийн ажиглалтын тэмдэглэлийн хуудас
            </span>
            <h2 className="text-xl font-bold text-gray-900 mt-1">
              {selectedFilterChild || "Суралцагч сонгогдоогүй байна"}
            </h2>
          </div>

          <div className="text-right text-xs text-gray-500 space-y-0.5">
            <p>
              Нийт ажиглалт: <strong className="text-gray-800">{filteredObservations.length} удаа</strong>
            </p>
            <p>
              Хавсаргасан зураг, бичлэг: <strong className="text-gray-800">{totalMediaCount} нэгж</strong>
            </p>
          </div>
        </div>

        {/* Тухайн хүүхдийн ажиглалтын жагсаалт */}
        {filteredObservations.length > 0 ? (
          <div className="space-y-4">
            {filteredObservations.map((obs, index) => (
              <div
                key={obs.id || index}
                className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-3 break-inside-avoid"
              >
                <div className="flex justify-between items-center border-b border-gray-200/80 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-pink-100 text-pink-700 font-bold text-xs flex items-center justify-center">
                      {index + 1}
                    </span>
                    <span className="text-xs font-bold text-pink-600 flex items-center gap-1">
                      <Eye size={14} /> Ажиглалт #{index + 1}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-gray-500 flex items-center gap-1">
                      <Calendar size={12} /> {obs.date}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(obs.id)}
                      title="Устгах"
                      className="no-print text-gray-400 hover:text-red-500 transition cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-gray-800 leading-relaxed whitespace-pre-line">
                  {obs.note}
                </p>

                {/* Хавсаргасан зураг, бичлэгүүд */}
                {obs.mediaList && obs.mediaList.length > 0 && (
                  <div className="pt-2 border-t border-gray-200/70">
                    <p className="text-[11px] font-semibold text-gray-500 mb-2 flex items-center gap-1">
                      <ImageIcon size={12} className="text-pink-500" /> Хавсаргасан баримт ({obs.mediaList.length}):
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {obs.mediaList.map((m, mIdx) => (
                        <div
                          key={mIdx}
                          className="aspect-video rounded-lg border border-gray-300 overflow-hidden bg-white shadow-sm"
                        >
                          {m.type === "image" ? (
                            <img
                              src={m.url}
                              alt={`Ажиглалт ${index + 1} зураг ${mIdx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <video
                              src={m.url}
                              controls
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-12 text-gray-400 space-y-2">
            <FileText size={28} className="mx-auto text-gray-300" />
            <p className="text-xs">
              <strong>{selectedFilterChild}</strong> суралцагчид бүртгэгдсэн ажиглалтын тэмдэглэл одоогоор алга байна.
            </p>
          </div>
        )}

        {/* Хэвлэх хуудасны доод талын баталгаажуулалт */}
        <div className="pt-8 border-t border-gray-300 flex justify-between items-center text-xs text-gray-600">
          <div>
            <p>АЖИГЛАЛТ ХӨТӨЛСӨН БАГШ: .................................... / /</p>
          </div>
          <div>
            <p>Хэвлэсэн огноо: {new Date().toISOString().split("T")[0]}</p>
          </div>
        </div>
      </div>
    </div>
  );
}