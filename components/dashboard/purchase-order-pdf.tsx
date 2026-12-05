"use client";

import React from "react";
import {
  Document,
  Page,
  View,
  Text,
  Image,
  StyleSheet,
  Font,
} from "@react-pdf/renderer";
import type { PurchaseOrder } from "@/types";

Font.register({
  family: "IBM Plex Sans Arabic",
  fonts: [
    {
      src: "https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans-arabic@5.0.13/files/ibm-plex-sans-arabic-arabic-400-normal.woff",
      fontWeight: 400,
    },
    {
      src: "https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans-arabic@5.0.13/files/ibm-plex-sans-arabic-arabic-700-normal.woff",
      fontWeight: 700,
    },
  ],
});

const styles = StyleSheet.create({
  page: {
    padding: 40,
    paddingBottom: 60,
    fontFamily: "IBM Plex Sans Arabic",
    fontSize: 10,
    color: "#1a1a1a",
    direction: "rtl",
  },
  header: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    paddingBottom: 12,
  },
  headerRight: { alignItems: "flex-end" },
  workshopName: { fontSize: 15, fontWeight: 700, marginBottom: 4, textAlign: "right" },
  title: { fontSize: 18, fontWeight: 700, color: "#333", marginBottom: 4, textAlign: "right" },
  meta: { fontSize: 9, color: "#666", textAlign: "right", marginBottom: 2 },
  logo: { width: 52, height: 52, objectFit: "contain" as const, borderRadius: 6 },
  infoBox: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    backgroundColor: "#f8fafc",
    padding: 10,
    borderRadius: 4,
    marginBottom: 16,
  },
  infoCol: { width: "48%", alignItems: "flex-end" },
  infoLabel: { fontSize: 8, color: "#64748b", marginBottom: 2, textAlign: "right" },
  infoVal: { fontSize: 10, fontWeight: 700, textAlign: "right", marginBottom: 2 },
  tableHeader: {
    flexDirection: "row-reverse",
    backgroundColor: "#f1f5f9",
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#cbd5e1",
  },
  tableRow: {
    flexDirection: "row-reverse",
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  colName: { width: "36%", textAlign: "right", fontSize: 9 },
  colUnit: { width: "12%", textAlign: "center", fontSize: 9 },
  colQty: { width: "12%", textAlign: "center", fontSize: 9 },
  colRec: { width: "12%", textAlign: "center", fontSize: 9 },
  colCost: { width: "14%", textAlign: "left", fontSize: 9 },
  colTotal: { width: "14%", textAlign: "left", fontSize: 9, fontWeight: 700 },
  totalsBox: {
    marginTop: 16,
    alignSelf: "flex-start",
    width: "45%",
    backgroundColor: "#f8fafc",
    padding: 10,
    borderRadius: 4,
  },
  totalRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  totalBold: {
    fontSize: 11,
    fontWeight: 700,
    borderTopWidth: 1,
    borderTopColor: "#cbd5e1",
    paddingTop: 4,
    marginTop: 4,
  },
  notesBox: {
    marginTop: 16,
    padding: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 4,
  },
});

export function PurchaseOrderPDF({
  po,
  currency,
  workshopName,
  workshopLogo,
  stageLabel,
}: {
  po: PurchaseOrder;
  currency: string;
  workshopName: string;
  workshopLogo?: string | null;
  stageLabel: string;
}) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerRight}>
            {workshopName ? (
              <Text style={styles.workshopName}>{workshopName}</Text>
            ) : null}
            <Text style={styles.title}>أمر شراء / طلب توريد</Text>
            <Text style={styles.meta}>رقم الأمر: {po.poNumber}</Text>
            <Text style={styles.meta}>
              التاريخ: {new Date(po.createdAt).toLocaleDateString("ar-IQ")}
            </Text>
            <Text style={styles.meta}>الحالة: {stageLabel}</Text>
          </View>
          {workshopLogo ? <Image src={workshopLogo} style={styles.logo} /> : null}
        </View>

        <View style={styles.infoBox}>
          <View style={styles.infoCol}>
            <Text style={styles.infoLabel}>بيانات المورد</Text>
            <Text style={styles.infoVal}>{po.supplierName}</Text>
            <Text style={styles.meta}>الهاتف: {po.supplierPhone}</Text>
          </View>
          <View style={styles.infoCol}>
            <Text style={styles.infoLabel}>بيانات الطلب</Text>
            <Text style={styles.infoVal}>الطالب: {po.requestedBy}</Text>
            {po.expectedDeliveryDate ? (
              <Text style={styles.meta}>
                التسليم المتوقع: {po.expectedDeliveryDate}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.tableHeader}>
          <Text style={styles.colName}>الصنف</Text>
          <Text style={styles.colUnit}>الوحدة</Text>
          <Text style={styles.colQty}>المطلوب</Text>
          <Text style={styles.colRec}>المستلم</Text>
          <Text style={styles.colCost}>سعر الوحدة</Text>
          <Text style={styles.colTotal}>الإجمالي</Text>
        </View>

        {po.items.map((item) => (
          <View key={item.productId} style={styles.tableRow}>
            <Text style={styles.colName}>{item.productName}</Text>
            <Text style={styles.colUnit}>{item.unit}</Text>
            <Text style={styles.colQty}>{item.orderedQty}</Text>
            <Text style={styles.colRec}>{item.receivedQty}</Text>
            <Text style={styles.colCost}>
              {item.unitCost.toLocaleString()} {currency}
            </Text>
            <Text style={styles.colTotal}>
              {item.totalCost.toLocaleString()} {currency}
            </Text>
          </View>
        ))}

        <View style={styles.totalsBox}>
          <View style={styles.totalRow}>
            <Text>المجموع الفرعي</Text>
            <Text>
              {po.subtotal.toLocaleString()} {currency}
            </Text>
          </View>
          {po.discount > 0 ? (
            <View style={styles.totalRow}>
              <Text>الخصم</Text>
              <Text>
                -{po.discount.toLocaleString()} {currency}
              </Text>
            </View>
          ) : null}
          <View style={[styles.totalRow, styles.totalBold]}>
            <Text>الإجمالي الصافي</Text>
            <Text>
              {po.totalAmount.toLocaleString()} {currency}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text>المدفوع</Text>
            <Text>
              {po.paidAmount.toLocaleString()} {currency}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text>المتبقي</Text>
            <Text>
              {Math.max(0, po.totalAmount - po.paidAmount).toLocaleString()}{" "}
              {currency}
            </Text>
          </View>
        </View>

        {po.notes ? (
          <View style={styles.notesBox}>
            <Text style={styles.infoLabel}>ملاحظات</Text>
            <Text>{po.notes}</Text>
          </View>
        ) : null}
      </Page>
    </Document>
  );
}
