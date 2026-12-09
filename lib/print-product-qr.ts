import QRCode from "qrcode";
import type { Product } from "@/types";

/** Value encoded in the product QR label (manual code, else product id). */
export function productQrValue(product: Pick<Product, "id" | "barcode">): string {
  const code = product.barcode?.trim();
  return code || product.id;
}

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

  const w = window.open("", "_blank", "noopener,noreferrer,width=420,height=560");
  if (!w) {
    throw new Error("popup_blocked");
  }

  const safeName = escapeHtml(product.name);
  const safeValue = escapeHtml(value);
  const price = Number(product.salePrice) || 0;

  w.document.write(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>QR — ${safeName}</title>
  <style>
    @page { margin: 8mm; size: auto; }
    body {
      margin: 0;
      font-family: Tahoma, Arial, sans-serif;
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
  <script>
    window.onload = function () {
      setTimeout(function () {
        window.focus();
        window.print();
      }, 150);
    };
  </script>
</body>
</html>`);
  w.document.close();
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
