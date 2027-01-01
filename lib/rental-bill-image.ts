/**
 * Draws a rent bill as a picture the owner can send to a tenant on Telegram or Messenger.
 * Everything is drawn in the browser: nothing is uploaded, and the tenant needs no app.
 */

export type BillImageRow = { label: string; value: string; tone?: "good" | "bad" };

export type BillImageInput = {
  /** Such as "Riverside · Room 3". */
  title: string;
  /** Such as "Bill for February 2027". */
  subtitle: string;
  tenant: string | null;
  lines: { label: string; detail?: string; amount: string }[];
  totalLabel: string;
  total: string;
  /** Paid so far, still owed, owed from earlier months. */
  rows: BillImageRow[];
  /** Such as "Pay by 5 Feb". */
  due: string;
  /** Green for good news, such as a bill paid in full; orange otherwise. */
  dueTone?: "good";
  paymentTitle: string;
  paymentNote: string | null;
  /** The owner's own bank QR picture, as a data URL. */
  qr: string | null;
  footer: string;
};

const WIDTH = 1080;
const PAD = 72;
const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const BRAND = "#f97316";
const GOOD = "#047857";
const BAD = "#be123c";

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read the QR picture."));
    image.src = source;
  });
}

/** Breaks text into lines that fit, at word boundaries, which Khmer marks without spaces. */
function wrap(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "word" }) : null;
  const pieces = segmenter ? [...segmenter.segment(text)].map((part) => part.segment) : text.split(/(\s+)/);
  const lines: string[] = [];
  let current = "";
  for (const piece of pieces) {
    const next = current + piece;
    if (current !== "" && context.measureText(next).width > width) {
      lines.push(current.trimEnd());
      current = piece.trimStart();
    } else {
      current = next;
    }
  }
  if (current.trim() !== "") lines.push(current.trimEnd());
  return lines.length ? lines : [""];
}

/**
 * Lays the bill out once to measure it and again to draw it, so the picture is exactly as tall as its content.
 * Returns a PNG.
 */
export async function drawBillImage(input: BillImageInput): Promise<Blob> {
  if (typeof document !== "undefined" && document.fonts) await document.fonts.ready;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const qr = input.qr ? await loadImage(input.qr) : null;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw pictures.");
  const font = (weight: number, size: number) => `${weight} ${size}px ${family}`;
  const inner = WIDTH - PAD * 2;

  const layout = (draw: boolean): number => {
    const text = (value: string, x: number, y: number, style: string, color: string, align: CanvasTextAlign = "left") => {
      if (!draw) return;
      context.font = style;
      context.fillStyle = color;
      context.textAlign = align;
      context.fillText(value, x, y);
    };

    // Header band.
    let y = 0;
    const headerLines = (() => { context.font = font(700, 52); return wrap(context, input.title, inner); })();
    const headerHeight = 96 + headerLines.length * 64 + 56 + (input.tenant ? 48 : 0);
    if (draw) {
      context.fillStyle = BRAND;
      context.fillRect(0, 0, WIDTH, headerHeight);
    }
    y = 112;
    headerLines.forEach((line) => { text(line, PAD, y, font(700, 52), "#ffffff"); y += 64; });
    text(input.subtitle, PAD, y, font(500, 36), "#fff7ed");
    y += 48;
    if (input.tenant) { text(input.tenant, PAD, y, font(500, 32), "#ffedd5"); y += 48; }
    y = headerHeight + 72;

    // Lines: label and detail on the left, amount on the right.
    for (const line of input.lines) {
      context.font = font(600, 36);
      const amountWidth = context.measureText(line.amount).width;
      const labelLines = wrap(context, line.label, inner - amountWidth - 32);
      labelLines.forEach((label, index) => {
        text(label, PAD, y, font(600, 36), INK);
        if (index === 0) text(line.amount, WIDTH - PAD, y, font(600, 36), INK, "right");
        y += 46;
      });
      if (line.detail) {
        context.font = font(400, 28);
        wrap(context, line.detail, inner - amountWidth - 32).forEach((detail) => { text(detail, PAD, y - 6, font(400, 28), MUTED); y += 38; });
      }
      y += 18;
    }

    // Total.
    if (draw) { context.fillStyle = LINE; context.fillRect(PAD, y - 20, inner, 3); }
    y += 44;
    text(input.totalLabel, PAD, y, font(700, 44), INK);
    text(input.total, WIDTH - PAD, y, font(800, 52), INK, "right");
    y += 72;

    // Paid so far and still owed.
    for (const row of input.rows) {
      const color = row.tone === "good" ? GOOD : row.tone === "bad" ? BAD : INK;
      text(row.label, PAD, y, font(500, 34), MUTED);
      text(row.value, WIDTH - PAD, y, font(700, 36), color, "right");
      y += 54;
    }

    // Due date, as a pill.
    y += 12;
    context.font = font(700, 34);
    const dueWidth = context.measureText(input.due).width + 56;
    if (draw) {
      context.fillStyle = input.dueTone === "good" ? "#ecfdf5" : "#fff7ed";
      context.beginPath();
      context.roundRect(PAD, y - 46, dueWidth, 68, 34);
      context.fill();
    }
    text(input.due, PAD + 28, y, font(700, 34), input.dueTone === "good" ? GOOD : "#c2410c");
    y += 80;

    // How to pay: the owner's note and their own bank QR.
    if (input.paymentNote || qr) {
      if (draw) { context.fillStyle = LINE; context.fillRect(PAD, y, inner, 3); }
      y += 76;
      text(input.paymentTitle, WIDTH / 2, y, font(700, 38), INK, "center");
      y += 24;
      if (input.paymentNote) {
        context.font = font(600, 34);
        wrap(context, input.paymentNote, inner).forEach((line) => { y += 48; text(line, WIDTH / 2, y, font(600, 34), INK, "center"); });
      }
      if (qr) {
        y += 36;
        const scale = Math.min(720 / qr.naturalWidth, 1000 / qr.naturalHeight, 1.5);
        const width = qr.naturalWidth * scale;
        const height = qr.naturalHeight * scale;
        if (draw) context.drawImage(qr, (WIDTH - width) / 2, y, width, height);
        y += height;
      }
      y += 24;
    }

    y += 56;
    text(input.footer, WIDTH / 2, y, font(500, 26), MUTED, "center");
    return y + 56;
  };

  const height = Math.ceil(layout(false));
  canvas.width = WIDTH;
  canvas.height = height;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, WIDTH, height);
  context.textBaseline = "alphabetic";
  layout(true);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not make the picture."))), "image/png");
  });
}

/**
 * A picture the owner picked, made small enough to keep with the property: the longest side at most
 * 1000 pixels, as JPEG on white. A QR code stays easy to scan at this size.
 */
export async function shrinkPicture(file: File, maxLength = 390_000): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    for (const [side, quality] of [[1000, 0.9], [1000, 0.8], [800, 0.8], [640, 0.75]] as const) {
      const scale = Math.min(side / Math.max(image.naturalWidth, image.naturalHeight), 1);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) break;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= maxLength) return data;
    }
    throw new Error("This picture is too big. Try a screenshot of just the QR.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
