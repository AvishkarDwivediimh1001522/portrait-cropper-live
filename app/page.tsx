"use client";

import React, { useState, useRef } from "react";

interface ProcessStats {
  inputFormat: string;
  originalSize: string;
  originalDims: string;
  outputDims: string;
  finalSize: string;
  quality: number;
  elapsedMs: number;
}

export default function PortraitCropperPage() {
  const [status, setStatus] = useState<{ type: "loading" | "error"; message: string } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [downloadName, setDownloadName] = useState<string>("portrait_4x6.jpg");
  const [stats, setStats] = useState<ProcessStats | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUrlRef = useRef<string | null>(null);

  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const detectHeic = async (file: File): Promise<boolean> => {
    if (file.type === "image/heic" || file.type === "image/heif") return true;
    if (/\.(heic|heif)$/i.test(file.name)) return true;
    try {
      const buffer = await file.slice(0, 12).arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const box = String.fromCharCode(...bytes.slice(4, 12));
      return /ftyp(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/i.test(box);
    } catch {
      return false;
    }
  };

  const decodeOrientedBitmap = async (
    blob: Blob
  ): Promise<ImageBitmap | HTMLImageElement> => {
    if (typeof window !== "undefined" && "createImageBitmap" in window) {
      try {
        return await createImageBitmap(blob, { imageOrientation: "from-image" });
      } catch {
        // Fallback to HTMLImageElement if browser rejects options
      }
    }

    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Could not decode image. File may be corrupted or unsupported."));
      };
      img.src = url;
    });
  };

  const canvasToBlob = (canvas: HTMLCanvasElement, quality: number): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Canvas JPEG export failed."))),
        "image/jpeg",
        quality
      );
    });
  };

  const processImage = async (file: File) => {
    const startTime = performance.now();
    setPreviewUrl(null);
    setStats(null);

    try {
      const isHeic = await detectHeic(file);
      let workingBlob: Blob = file;

      if (isHeic) {
        setStatus({
          type: "loading",
          message: "Detected iPhone HEIC photo — decoding via WebAssembly...",
        });
        const heic2any = (await import("heic2any")).default;
        const converted = await heic2any({
          blob: file,
          toType: "image/jpeg",
          quality: 0.92,
        });
        workingBlob = Array.isArray(converted) ? converted[0] : converted;
      }

      setStatus({
        type: "loading",
        message: "Normalizing EXIF orientation, cropping to 4:6, and compressing...",
      });

      const source = await decodeOrientedBitmap(workingBlob);
      const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
      const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

      if (!srcW || !srcH) {
        throw new Error("Invalid image dimensions (0×0).");
      }

      // 4:6 portrait target ratio (2:3 = 0.6667)
      const TARGET_RATIO = 4 / 6;
      const srcRatio = srcW / srcH;

      let cropW: number;
      let cropH: number;
      let cropX: number;
      let cropY: number;

      if (srcRatio > TARGET_RATIO) {
        // Wider than 4:6 -> crop left and right edges equally
        cropH = srcH;
        cropW = Math.round(srcH * TARGET_RATIO);
        cropX = Math.floor((srcW - cropW) / 2);
        cropY = 0;
      } else {
        // Taller than 4:6 -> crop top and bottom edges equally
        cropW = srcW;
        cropH = Math.round(srcW / TARGET_RATIO);
        cropX = 0;
        cropY = Math.floor((srcH - cropH) / 2);
      }

      // Memory guardrail: cap portrait height at 2400px (1600x2400)
      const MAX_HEIGHT = 2400;
      let outH = Math.min(cropH, MAX_HEIGHT);
      let outW = Math.round(outH * TARGET_RATIO);

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("2D canvas context unavailable.");

      const renderToCanvas = (w: number, h: number) => {
        canvas.width = w;
        canvas.height = h;
        // White fill prevents transparent PNGs from turning black in JPEG
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, w, h);
      };

      renderToCanvas(outW, outH);

      // Free ImageBitmap memory immediately
      if ("close" in source && typeof source.close === "function") {
        source.close();
      }

      // Strict < 1,900,000 bytes cap (passes both 2 MB decimal and 2 MiB binary checks)
      const MAX_BYTES = 1_900_000;
      let quality = 0.92;
      let finalBlob = await canvasToBlob(canvas, quality);

      while (finalBlob.size > MAX_BYTES && quality > 0.45) {
        quality = Math.max(0.45, +(quality - 0.07).toFixed(2));
        finalBlob = await canvasToBlob(canvas, quality);
      }

      // Dimension fallback for ultra-dense images
      while (finalBlob.size > MAX_BYTES && outH > 600) {
        outH = Math.round(outH * 0.8);
        outW = Math.round(outH * TARGET_RATIO);
        renderToCanvas(outW, outH);
        finalBlob = await canvasToBlob(canvas, quality);
      }

      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(finalBlob);
      activeUrlRef.current = nextUrl;

      const baseName = file.name.replace(/\.[^/.]+$/, "") || "photo";
      setDownloadName(`${baseName}_4x6.jpg`);
      setPreviewUrl(nextUrl);
      setStats({
        inputFormat: isHeic ? "HEIC -> JPEG" : file.type || "Image",
        originalSize: formatBytes(file.size),
        originalDims: `${srcW}×${srcH}`,
        outputDims: `${outW}×${outH} (4:6)`,
        finalSize: formatBytes(finalBlob.size),
        quality: Math.round(quality * 100),
        elapsedMs: Math.round(performance.now() - startTime),
      });
      setStatus(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to process image.";
      setStatus({ type: "error", message });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processImage(file);
      e.target.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processImage(file);
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        <header>
          <h1 className="text-2xl font-bold tracking-tight">
            4:6 Portrait Auto-Cropper & {"<2 MB"} Compressor
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            100% client-side processing — supports JPG, PNG, WebP, and sideways iPhone HEIC photos.
          </p>
        </header>

        {/* Upload Zone */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-lg p-9 text-center cursor-pointer transition ${
              isDragging
                ? "border-slate-900 bg-slate-100"
                : "border-slate-300 hover:border-slate-800 hover:bg-slate-50"
            }`}
          >
            <p className="font-semibold text-base">Drop any photo here or click to upload</p>
            <p className="text-xs text-slate-500 mt-1">
              Auto-crops to 4:6 portrait • Compresses under 2 MB • Private in-browser processing
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.heic,.heif"
            onChange={handleFileChange}
            className="hidden"
          />

          {status && (
            <div
              className={`mt-4 px-4 py-2.5 rounded-lg text-sm font-medium ${
                status.type === "loading"
                  ? "bg-blue-50 text-blue-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {status.message}
            </div>
          )}
        </section>

        {/* Result Preview & Download */}
        {previewUrl && stats && (
          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="bg-slate-100 border border-slate-200 rounded-lg p-3 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Cropped 4:6 portrait preview"
                className="max-h-96 mx-auto rounded shadow-sm object-contain"
              />
              <span className="inline-block mt-2.5 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                4:6 Portrait Ready
              </span>
            </div>

            <div className="space-y-4">
              <ul className="border border-slate-200 rounded-lg divide-y divide-slate-200 text-sm">
                <li className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-500">Input Format</span>
                  <span className="font-semibold">{stats.inputFormat}</span>
                </li>
                <li className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-500">Original Size / Dims</span>
                  <span className="font-semibold">
                    {stats.originalSize} ({stats.originalDims})
                  </span>
                </li>
                <li className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-500">Output Dimensions</span>
                  <span className="font-semibold">{stats.outputDims}</span>
                </li>
                <li className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-500">Final File Size</span>
                  <span className="font-semibold text-emerald-700">{stats.finalSize}</span>
                </li>
                <li className="flex justify-between px-3.5 py-2.5">
                  <span className="text-slate-500">JPEG Quality / Time</span>
                  <span className="font-semibold">
                    Q={stats.quality}% • {stats.elapsedMs} ms
                  </span>
                </li>
              </ul>

              <a
                href={previewUrl}
                download={downloadName}
                className="block w-full text-center py-3 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition"
              >
                Download 4:6 Photo
              </a>
            </div>
          </section>
        )}

        {/* Technical Breakdown for Interviewers */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm text-sm text-slate-600">
          <details>
            <summary className="cursor-pointer font-semibold text-slate-900">
              Under the Hood: How 10 MB Sideways HEIC Uploads Are Handled
            </summary>
            <ul className="mt-3 space-y-2 list-disc pl-5">
              <li>
                <strong>Magic-Byte HEIC Detection & WASM Decoding:</strong> Detects{" "}
                <code>.heic</code>/<code>.heif</code> via MIME type, filename, or ISO BMFF header
                bytes (<code>ftypheic</code>/<code>mif1</code>) and converts via{" "}
                <code>heic2any</code> in WebAssembly.
              </li>
              <li>
                <strong>Orientation Normalization:</strong> Uses{" "}
                <code>{'createImageBitmap(blob, { imageOrientation: "from-image" })'}</code> to
                resolve EXIF orientation tags (1–8) without double-rotating pixels.
              </li>
              <li>
                <strong>Memory Guardrail:</strong> Caps maximum portrait height at{" "}
                <code>2400px</code> (<code>1600×2400</code>) and closes bitmaps immediately so 48MP
                phone photos do not crash mobile Safari tabs.
              </li>
              <li>
                <strong>Centered 4:6 Crop & White Matte:</strong> Computes centered{" "}
                <code>2:3</code> crop bounds and fills a white canvas background first so
                transparent PNGs never export with black backgrounds.
              </li>
              <li>
                <strong>Iterative Quality Loop ({"< 1.90 MB"}):</strong> Steps JPEG quality down
                from <code>0.92</code> (with dimension fallback) to stay safely under both 2 MB
                decimal (2,000,000 B) and 2 MiB binary (2,097,152 B) limits.
              </li>
            </ul>
          </details>
        </section>
      </div>
    </main>
  );
}