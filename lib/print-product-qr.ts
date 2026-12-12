import QRCode from "qrcode";
import type { Product } from "@/types";

/** Value encoded in the product QR label (manual code, else product id). */
export function productQrValue(product: Pick<Product, "id" | "barcode">): string {
  const code = product.barcode?.trim();
  return code || product.id;
}

/**
 * Print via hidden iframe — no popup window (browsers block those after await).
 */
export async function printProductQrLabel(
  product: Pick<Product, "id" | "name" | "barcode" | "salePrice">,
  currencySymbol = "د.ع",
): Promise<void> {
  const value = productQrValue(product);
  const qrDataUrl = await QRCode.toDataURL(value, {
    width: 280,
    margin: 1,
    errorCorrectionLevel: "M",
  });

  const safeName = escapeHtml(product.name);
  const safeValue = escapeHtml(value);
  const price = Number(product.salePrice) || 0;

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>QR — ${safeName}</title>
  <style>
    @page { margin: 8mm; size: auto; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: Tahoma, Arial, sans-serif;
      background: #fff;
      color: #111;
    }
    body {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
    }
    .label {
      text-align: center;
      padding: 12px;
      max-width: 320px;
    }
    .name {
      font-size: 18px;
      font-weight: 700;
      margin: 0 0 8px;
      line-height: 1.3;
      word-break: break-word;
    }
    .price {
      font-size: 14px;
      margin: 0 0 12px;
      color: #333;
    }
    img {
      width: 220px;
      height: 220px;
      display: block;
      margin: 0 auto;
    }
    .code {
      margin-top: 10px;
      font-size: 12px;
      letter-spacing: 0.02em;
      direction: ltr;
      unicode-bidi: isolate;
      word-break: break-all;
    }
  </style>
</head>
<body>
  <div class="label">
    <p class="name">${safeName}</p>
    <p class="price">${price.toLocaleString("ar-IQ")} ${escapeHtml(currencySymbol)}</p>
    <img src="${qrDataUrl}" alt="QR" />
    <p class="code">${safeValue}</p>
  </div>
</body>
</html>`;

  await printHtmlDocument(html);
}

function printHtmlDocument(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("no_document"));
      return;
    }

    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";

    const cleanup = () => {
      try {
        iframe.remove();
      } catch {
        /* ignore */
      }
    };

    iframe.onload = () => {
      const win = iframe.contentWindow;
      if (!win) {
        cleanup();
        reject(new Error("print_frame_missing"));
        return;
      }

      // Wait a tick so the QR image paints before print dialog
      setTimeout(() => {
        try {
          win.focus();
          win.print();
          resolve();
        } catch (error) {
          reject(error instanceof Error ? error : new Error("print_failed"));
        } finally {
          // Keep frame briefly so some browsers finish spooling
          setTimeout(cleanup, 1500);
        }
      }, 200);
    };

    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      cleanup();
      reject(new Error("print_frame_missing"));
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();
  });
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
