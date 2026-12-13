"use client";

import React, { useState, useEffect } from "react";
import {
  Plus,
  Trash2,
  User,
  Calendar,
  Image as ImageIcon,
  MessageSquare,
  FileText,
  X,
  Printer,
} from "lucide-react";
import {
  saveStorageData,
  getStorageData,
  saveMediaBlob,
  resolveMediaUrl,
} from "@/lib/storage";

interface MediaItem {
  url: string;
  type: "image" | "video" | "pdf";
  name?: string;
}

interface InterviewItem {
  id: string | number;
  child: string;
  type: string;
  date: string;
  note: string;
  mediaList?: MediaItem[];
}

function MediaViewer({ item, alt }: { item: MediaItem; alt: string }) {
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

  if (item.type === "image") {
    return <img src={src} alt={alt} className="w-full h-full object-cover" />;
  }
  if (item.type === "video") {
    return <video src={src} controls className="w-full h-full object-cover" />;
  }
  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      className="text-xs font-bold text-blue-600 underline p-2 text-center block"
    >
      📄 {item.name || "PDF баримт харах"}
    </a>
  );
}

export default function InterviewsPage() {
  const [children, setChildren] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<InterviewItem[]>([]);

  const [selectedFilterChild, setSelectedFilterChild] = useState<string>("ALL");
  const [childInput, setChildInput] = useState<string>("");
  const [interviewType, setInterviewType] = useState<string>("Хүүхэдтэй хийсэн ярилцлага");
  const [dateInput, setDateInput] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [noteInput, setNoteInput] = useState<string>("");
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    async function loadData() {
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
        setChildInput(`${mergedChildren[0].name} (${mergedChildren[0].group})`);
      }

      const savedInt = await getStorageData<InterviewItem[]>("app_interviews", []);
      const sorted = [...savedInt].sort((a, b) =>
        (b.date || "").localeCompare(a.date || "")
      );
      setInterviews(sorted);
    }
    loadData();
  }, []);

  // Зураг, бичлэг, PDF-ийг хязгааргүй IndexedDB сан руу хадгалах
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newItems: MediaItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      let type: "image" | "video" | "pdf" = "image";
      if (file.type.startsWith("video/")) type = "video";
      else if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        type = "pdf";
      }

      const idbUrl = await saveMediaBlob(file);
      newItems.push({
        url: idbUrl,
        type,
        name: file.name,
      });
    }
    setMediaList((prev) => [...prev, ...newItems]);
    e.target.value = "";
  };

  const handleAddInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!childInput || !noteInput.trim()) {
      alert("Суралцагч болон ярилцлагын тэмдэглэлийг оруулна уу.");
      return;
    }

    try {
      setIsSaving(true);
      const newEntry: InterviewItem = {
        id: Date.now(),
        child: childInput,
        type: interviewType,
        date: dateInput,
        note: noteInput.trim(),
        mediaList,
      };

      const updated = [newEntry, ...interviews];
      setInterviews(updated);
      await saveStorageData("app_interviews", updated);

      setNoteInput("");
      setMediaList([]);
    } catch (err) {
      console.error("Хадгалахад алдаа гарлаа:", err);
      alert("Хадгалах үед алдаа гарлаа. Дахин оролдоно уу.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string | number) => {
    if (!confirm("Энэ ярилцлагын тэмдэглэлийг устгах уу?")) return;
    const updated = interviews.filter((item) => item.id !== id);
    setInterviews(updated);
    await saveStorageData("app_interviews", updated);
  };

  const filteredInterviews =
    selectedFilterChild === "ALL"
      ? interviews
      : interviews.filter((i) => i.child === selectedFilterChild);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex justify-between items-center flex-wrap gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            Ярилцлагын тэмдэглэл 💬
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            Хүүхэд болон эцэг эхтэй хийсэн ярилцлага, зураг, бичлэг, PDF баримтыг хязгааргүй хадгалах
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white p-2 rounded-2xl border border-gray-200 shadow-sm">
          <User size={15} className="text-pink-500 ml-1" />
          <select
            value={selectedFilterChild}
            onChange={(e) => setSelectedFilterChild(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-bold text-pink-600 focus:outline-none bg-pink-50/40 cursor-pointer"
          >
            <option value="ALL">Бүх суралцагч ({interviews.length})</option>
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
            onClick={() => window.print()}
            className="bg-pink-500 hover:bg-pink-600 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Printer size={15} /> Хэвлэх
          </button>
        </div>
      </div>

      {/* ШИНЭ ЯРИЛЦЛАГА БҮРТГЭХ МАЯГТ */}
      <form
        onSubmit={handleAddInterview}
        className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-4 print:hidden"
      >
        <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
          <Plus size={16} className="text-pink-500" /> Шинэ ярилцлага бүртгэх
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Суралцагч
            </label>
            <select
              value={childInput}
              onChange={(e) => setChildInput(e.target.value)}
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
              Ярилцлагын төрөл
            </label>
            <select
              value={interviewType}
              onChange={(e) => setInterviewType(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 focus:outline-none focus:border-pink-400"
            >
              <option value="Хүүхэдтэй хийсэн ярилцлага">Хүүхэдтэй хийсэн ярилцлага</option>
              <option value="Эцэг эхтэй хийсэн ярилцлага">Эцэг эхтэй хийсэн ярилцлага</option>
              <option value="Ганцаарчилсан уулзалт">Ганцаарчилсан уулзалт</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Огноо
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
            Ярилцлагын тэмдэглэл
          </label>
          <textarea
            rows={3}
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Хүүхэд болон асран хамгаалагчийн хэлсэн санал бодол, харилцан ярианы гол агуулгыг бичнэ үү..."
            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs text-gray-800 focus:outline-none focus:border-pink-400"
          />
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <label className="cursor-pointer bg-gray-50 hover:bg-gray-100 border border-dashed border-gray-300 px-3 py-2 rounded-xl text-xs font-semibold text-gray-600 flex items-center gap-2 transition">
            <ImageIcon size={15} className="text-pink-500" />
            Зураг / Бичлэг / PDF хавсаргах (Хязгааргүй)
            <input
              type="file"
              accept="image/*,video/*,application/pdf"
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
            <Plus size={15} /> {isSaving ? "Хадгалж байна..." : "Ярилцлага хадгалах"}
          </button>
        </div>

        {mediaList.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-2">
            {mediaList.map((m, idx) => (
              <div
                key={idx}
                className="relative aspect-video rounded-lg border border-gray-200 overflow-hidden bg-black/5 flex items-center justify-center"
              >
                <MediaViewer item={m} alt="preview" />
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

      {/* ЯРИЛЦЛАГЫН ЖАГСААЛТ */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-4">
        <h2 className="text-sm font-bold text-gray-800 border-b border-gray-100 pb-2">
          Бүртгэгдсэн ярилцлагууд ({filteredInterviews.length})
        </h2>

        {filteredInterviews.length > 0 ? (
          <div className="space-y-4">
            {filteredInterviews.map((item, idx) => (
              <div
                key={item.id || idx}
                className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-2.5"
              >
                <div className="flex justify-between items-center flex-wrap gap-2 border-b border-gray-200/70 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-pink-600 flex items-center gap-1">
                      <MessageSquare size={14} /> {item.child}
                    </span>
                    <span className="text-[11px] bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded border border-blue-100">
                      {item.type}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-500 flex items-center gap-1">
                      <Calendar size={12} /> {item.date}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="text-gray-400 hover:text-red-500 transition cursor-pointer print:hidden"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-gray-800 leading-relaxed whitespace-pre-line">
                  {item.note}
                </p>

                {item.mediaList && item.mediaList.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-2 border-t border-gray-200/70">
                    {item.mediaList.map((m, mIdx) => (
                      <div
                        key={mIdx}
                        className="aspect-video rounded-lg border border-gray-300 overflow-hidden bg-white shadow-sm flex items-center justify-center"
                      >
                        <MediaViewer item={m} alt={`Ярилцлага ${idx + 1} баримт`} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-10 text-gray-400 space-y-2">
            <FileText size={26} className="mx-auto text-gray-300" />
            <p className="text-xs">Ярилцлагын тэмдэглэл одоогоор байхгүй байна.</p>
          </div>
        )}
      </div>
    </div>
  );
}