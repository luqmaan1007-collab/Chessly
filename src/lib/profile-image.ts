const MAX_PROFILE_IMAGE_BYTES = 450 * 1024;
const MAX_SOURCE_IMAGE_BYTES = 20 * 1024 * 1024;

function loadImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file).then((bitmap) => ({
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    }));
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    });
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("This image could not be opened. Try a JPG or PNG image."));
    };
    image.src = objectUrl;
  });
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("Image compression failed. Please try another image.")),
      "image/jpeg",
      quality,
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string"
      ? resolve(reader.result)
      : reject(new Error("Could not prepare the compressed image."));
    reader.onerror = () => reject(new Error("Could not read the compressed image."));
    reader.readAsDataURL(blob);
  });
}

/** Compresses a profile image to a JPEG data URL small enough for local profile storage. */
export async function compressProfileImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }
  if (file.size > MAX_SOURCE_IMAGE_BYTES) {
    throw new Error("Choose an image smaller than 20 MB.");
  }

  const loaded = await loadImage(file);
  try {
    if (!loaded.width || !loaded.height) throw new Error("This image has invalid dimensions.");

    const longestSide = Math.max(loaded.width, loaded.height);
    const initialScale = Math.min(1, 512 / longestSide);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image compression is not supported on this device.");

    const sizes = [512, 448, 384, 320, 256];
    const qualities = [0.86, 0.78, 0.70, 0.62, 0.54, 0.48];

    for (const maxSide of sizes) {
      const scale = Math.min(initialScale, maxSide / longestSide);
      canvas.width = Math.max(1, Math.round(loaded.width * scale));
      canvas.height = Math.max(1, Math.round(loaded.height * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(loaded.source, 0, 0, canvas.width, canvas.height);

      for (const quality of qualities) {
        const blob = await canvasBlob(canvas, quality);
        if (blob.size <= MAX_PROFILE_IMAGE_BYTES) return await blobToDataUrl(blob);
      }
    }

    throw new Error("This image could not be compressed enough. Try a smaller picture.");
  } finally {
    loaded.cleanup();
  }
}
