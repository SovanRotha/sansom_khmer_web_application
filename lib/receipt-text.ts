const ASSETS_PATH = "/tesseract";
const MAX_IMAGE_SIDE = 2400;
const TIME_LIMIT_MS = 45_000;
// Matches the backend limit for receipt_text.
const MAX_TEXT_LENGTH = 10_000;

/**
 * Draws the photo at a size that is quick to read, the right way up, and
 * without see-through areas.
 */
async function prepareImage(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

async function recognize(file: File): Promise<string> {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng+khm", OEM.LSTM_ONLY, {
    workerPath: `${ASSETS_PATH}/worker.min.js`,
    corePath: ASSETS_PATH,
    langPath: ASSETS_PATH,
    workerBlobURL: false,
  });
  const timer = window.setTimeout(() => void worker.terminate(), TIME_LIMIT_MS);
  try {
    // Keeps large amounts that the default mode drops when a photo is tilted.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN });
    const { data } = await worker.recognize(await prepareImage(file));
    return data.text;
  } finally {
    window.clearTimeout(timer);
    await worker.terminate();
  }
}

/**
 * Reads the text in a receipt photo inside the browser. Returns an empty
 * string when it cannot, so the server can try to read the photo instead.
 */
export async function readReceiptText(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) return "";
  let timer: number | undefined;
  const timeout = new Promise<string>((resolve) => {
    timer = window.setTimeout(() => resolve(""), TIME_LIMIT_MS);
  });
  try {
    const text = await Promise.race([recognize(file), timeout]);
    return text.trim().slice(0, MAX_TEXT_LENGTH);
  } catch {
    return "";
  } finally {
    window.clearTimeout(timer);
  }
}
