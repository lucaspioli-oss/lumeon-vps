"use client";

import { useState, useRef, useCallback } from "react";
import { Camera, Pencil, Check, X } from "lucide-react";
import { UserAvatar } from "./user-avatar";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface ProfileEditorProps {
  initialName: string;
  initialImage: string | null;
  level: number;
  xpProgress: number;
  levelTitle: string;
  username?: string;
}

function resizeImage(file: File, maxSize: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext("2d")!;

        // Crop to square center
        const min = Math.min(img.width, img.height);
        const sx = (img.width - min) / 2;
        const sy = (img.height - min) / 2;

        ctx.drawImage(img, sx, sy, min, min, 0, 0, maxSize, maxSize);
        resolve(canvas.toDataURL("image/webp", 0.8));
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function ProfileEditor({ initialName, initialImage, level, xpProgress, levelTitle, username }: ProfileEditorProps) {
  const [name, setName] = useState(initialName);
  const [image, setImage] = useState<string | null>(initialImage);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const saveName = useCallback(async () => {
    const trimmed = nameInput.trim();
    if (trimmed.length < 2 || trimmed === name) {
      setEditingName(false);
      setNameInput(name);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      if (res.ok) {
        const data = await res.json();
        setName(data.name);
        setNameInput(data.name);
      }
    } catch (err) {
      console.error("Error saving name:", err);
    } finally {
      setSaving(false);
      setEditingName(false);
    }
  }, [nameInput, name]);

  const handleImageChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const resized = await resizeImage(file, 200);
      setImage(resized); // Optimistic

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: resized }),
      });
      if (res.ok) {
        const data = await res.json();
        setImage(data.image);
      }
    } catch (err) {
      console.error("Error uploading image:", err);
    } finally {
      setUploadingImage(false);
      // Reset file input
      if (fileRef.current) fileRef.current.value = "";
    }
  }, []);

  const startEditing = useCallback(() => {
    setEditingName(true);
    setNameInput(name);
    setTimeout(() => nameRef.current?.focus(), 50);
  }, [name]);

  return (
    <div className="flex flex-col lg:flex-row items-center lg:items-start gap-6">
      {/* Avatar com botão de câmera */}
      <div className="relative group">
        <UserAvatar
          name={name}
          imageUrl={image || undefined}
          level={level}
          xpProgress={xpProgress}
          size="xl"
          showRing={true}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploadingImage}
          className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer z-20"
        >
          {uploadingImage ? (
            <DotSpinner size="md" className="text-white" />
          ) : (
            <Camera className="w-6 h-6 text-white" />
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={handleImageChange}
          className="hidden"
        />
      </div>

      {/* Info */}
      <div className="flex-1 text-center lg:text-left">
        {/* Nome editável */}
        <div className="flex items-center justify-center lg:justify-start gap-2 mb-2">
          {editingName ? (
            <div className="flex items-center gap-2">
              <input
                ref={nameRef}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveName();
                  if (e.key === "Escape") { setEditingName(false); setNameInput(name); }
                }}
                className="text-3xl lg:text-4xl font-black text-zinc-800 dark:text-zinc-100 bg-transparent border-b-2 border-primary-500 outline-none w-full max-w-xs"
                maxLength={50}
              />
              <button
                onClick={saveName}
                disabled={saving}
                className="p-1.5 rounded-lg bg-primary-500/20 hover:bg-primary-500/30 transition-colors"
              >
                {saving ? <DotSpinner size="sm" className="text-primary-400" /> : <Check className="w-4 h-4 text-primary-400" />}
              </button>
              <button
                onClick={() => { setEditingName(false); setNameInput(name); }}
                className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-4 h-4 text-zinc-400" />
              </button>
            </div>
          ) : (
            <button
              onClick={startEditing}
              className="group/name flex items-center gap-2 hover:opacity-80 transition-opacity"
            >
              <h1 className="text-3xl lg:text-4xl font-black text-zinc-800 dark:text-zinc-100">
                {name}
              </h1>
              <Pencil className="w-4 h-4 text-zinc-500 opacity-0 group-hover/name:opacity-100 transition-opacity" />
            </button>
          )}
        </div>
        {username && (
          <p className="text-sm text-zinc-500 mb-1">@{username}</p>
        )}
        <p className="text-lg text-zinc-400 mb-4">{levelTitle}</p>
      </div>
    </div>
  );
}
