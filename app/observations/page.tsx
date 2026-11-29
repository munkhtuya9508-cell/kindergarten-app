"use client";

import React, { useState, useEffect, useRef } from "react";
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
  Download,
  Upload,
  ShieldCheck,
} from "lucide-react";
import {
  saveStorageData,
  getStorageData,
  saveMediaBlob,
  resolveMediaUrl,
  exportFullBackup,
  importFullBackup,
} from "@/lib/storage";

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
  mediaList?: MediaItem[];
}

function MediaViewer({
  item,
  alt,
  className,
}: {
  item: MediaItem;
  alt: string;
  className?: string;
}) {
  const [src, setSrc] = useState<string>("");

  useEffect(() => {
    let active = true;
    resolveMediaUrl(item.url).then((resolved) => {
      if (active) setSrc(resolved);
    });
    return () => {
      active = false;
    };
  }, [item.url]);

  if (!src) {
    return (
      <div className="w-full h-full flex items-center justify-center text-[10px] text-gray-400">
        Ачаалж байна...
      </div>
    );
  }

  return item.type === "image" ? (
    <img src={src} alt={alt} className={className} />
  ) : (
    <video src={src} controls className={className} />
  );
}

export default function ObservationsPage() {
  const [children, setChildren] = useState<any[]>([]);
  const [observations, setObservations] = useState<ObservationItem[]>([]);

  const [selectedFilterChild, setSelectedFilterChild] = useState<string>("");
  const [childInput, setChildInput] = useState<string>("");
  const [dateInput, setDateInput] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [noteInput, setNoteInput] = useState<string>("");
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Нөөцлөх болон сэргээх төлөв
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  async function loadAllData() {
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

    if (mergedChildren.length > 0 && !selectedFilterChild) {
      const defaultChild = `${mergedChildren[0].name} (${mergedChildren[0].group})`;
      setSelectedFilterChild(defaultChild);
      setChildInput(defaultChild);
    }

    const savedObs = await getStorageData<ObservationItem[]>("app_observations", []);
    const sortedObs = [...savedObs].sort((a, b) =>
      (b.date || "").localeCompare(a.date || "")
    );
    setObservations(sortedObs);
  }

  useEffect(() => {
    loadAllData();
  }, []);

  // 1. БҮХ ӨГӨГДЛИЙГ ФАЙЛ БОЛГОЖ ХАДГАЛАХ (BACKUP)
  const handleBackupDownload = async () => {
    try {
      setIsBackingUp(true);
      const jsonString = await exportFullBackup();
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);

      const today = new Date().toISOString().split("T")[0];
      const a = document.createElement("a");
      a.href = url;
      a.download = `Ажиглалт_Нөөц_Файл_${today}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Нөөц файл үүсгэхэд алдаа гарлаа:", err);
      alert("Нөөц файл татахад алдаа гарлаа.");
    } finally {
      setIsBackingUp(false);
    }
  };

  // 2. ФАЙЛААС СЭРГЭЭХ (RESTORE)
  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsRestoring(true);
      const text = await file.text();
      const result = await importFullBackup(text);
      await loadAllData();
      alert(
        `Сэргээлт амжилттай дууслаа!\n• Ажиглалт: ${result.obsCount}\n• Ярилцлага: ${result.intCount}\n• Суралцагч: ${result.childCount}`
      );
    } catch (err) {
      console.error("Сэргээхэд алдаа гарлаа:", err);
      alert("Нөөц файлыг уншихад алдаа гарлаа. Зөв .json нөөц файл сонгосон эсэхээ шалгана уу.");
    } finally {
      setIsRestoring(false);
      e.target.value = "";
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newItems: MediaItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const isVideo = file.type.startsWith("video/");
      const idbUrl = await saveMediaBlob(file);
      newItems.push({
        url: idbUrl,
        type: isVideo ? "video" : "image",
        name: file.name,
      });
    }
    setMediaList((prev) => [...prev, ...newItems]);
    e.target.value = "";
  };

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

      setNoteInput("");
      setMediaList([]);
      setSelectedFilterChild(childInput);
    } catch (err) {
      console.error("Хадгалахад алдаа гарлаа:", err);
      alert("Хадгалах үед алдаа гарлаа. Та дахин оролдоно уу.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string | number) => {
    if (!confirm("Энэ ажиглалтын тэмдэглэлийг устгах уу?")) return;
    const updated = observations.filter((item) => item.id !== id);
    setObservations(updated);
    await saveStorageData("app_observations", updated);
  };

  const handlePrintChildObservations = () => {
    if (!selectedFilterChild) {
      alert("Хэвлэх суралцагчаа сонгоно уу.");
      return;
    }
    window.print();
  };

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

      {/* ДЭЭД ГАРЧИГ БА НӨӨЦЛӨХ / СЭРГЭЭХ ТОВЧНУУД */}
      <div className="space-y-3 print:hidden">
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              Ажиглалтын сан 👀
            </h1>
            <p className="text-xs text-gray-400 mt-1">
              Зураг, бичлэгийг багтаамжийн хязгааргүй хадгалах, нөөцлөх ба хүүхэд тус бүрээр хэвлэх
            </p>
          </div>

          {/* BACKUP БА RESTORE ТОВЧНУУД */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleBackupDownload}
              disabled={isBackingUp}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <Download size={15} />
              {isBackingUp ? "Бэлтгэж байна..." : "Бүх өгөгдлийг файл болгож хадгалах (Backup)"}
            </button>

            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              disabled={isRestoring}
              className="bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <Upload size={15} />
              {isRestoring ? "Сэргээж байна..." : "Файлаас сэргээх (Restore)"}
            </button>

            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFileChange}
              className="hidden"
            />
          </div>
        </div>

        {/* ХҮҮХЭД СОНГОХ БА ХЭВЛЭХ ХЭСЭГ */}
        <div className="flex items-center justify-between flex-wrap gap-3 bg-white p-3 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200/70">
            <ShieldCheck size={15} />
            <span>
              Өгөгдлөө алдахаас сэргийлж долоо хоног бүр <strong>Backup</strong> файл татаж хадгална уу.
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 px-1">
              <User size={15} className="text-pink-500" />
              <span className="text-xs font-semibold text-gray-500">Хүүхэд:</span>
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
      </div>

      {/* ШИНЭ АЖИГЛАЛТ БҮРТГЭХ МАЯГТ */}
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
            <input
              type="date"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 focus:outline-none focus:border-pink-400"
            />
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
            Зураг / Бичлэг хавсаргах (Хязгааргүй)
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
            className="bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            <Plus size={15} /> {isSaving ? "Хадгалж байна..." : "Тэмдэглэл хадгалах"}
          </button>
        </div>

        {mediaList.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-2">
            {mediaList.map((m, idx) => (
              <div
                key={idx}
                className="relative aspect-video rounded-lg border border-gray-200 overflow-hidden bg-black/5"
              >
                <MediaViewer item={m} alt="preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setMediaList((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5 hover:bg-red-500 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* ХҮҮХЭД ТУС БҮРЭЭР ХЭВЛЭХ А4 ХУУДАС */}
      <div
        id="printable-observation"
        className="bg-white p-8 rounded-2xl border border-gray-200 shadow-sm space-y-6"
      >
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
                          <MediaViewer
                            item={m}
                            alt={`Ажиглалт ${index + 1} зураг ${mIdx + 1}`}
                            className="w-full h-full object-cover"
                          />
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