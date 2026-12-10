"use client";

import * as React from "react";
import Link from "next/link";
import {
  Users,
  FileText,
  Package,
  MessageCircle,
  Car,
  Wrench,
  Receipt,
  Bell,
  CheckCircle2,
  Globe,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

function LanguageSwitcher() {
  const { locale, setLocale } = useTranslation();

  return (
    <div className="flex items-center gap-0.5 rounded-md border border-zinc-800/10 bg-white/70 p-0.5 backdrop-blur">
      <button
        type="button"
        onClick={() => setLocale("ar")}
        className={cn(
          "rounded px-2.5 py-1 text-xs font-medium transition-colors",
          locale === "ar"
            ? "bg-zinc-900 text-white"
            : "text-zinc-600 hover:text-zinc-900",
        )}
      >
        ع
      </button>
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={cn(
          "rounded px-2.5 py-1 text-xs font-medium transition-colors",
          locale === "en"
            ? "bg-zinc-900 text-white"
            : "text-zinc-600 hover:text-zinc-900",
        )}
      >
        EN
      </button>
    </div>
  );
}

function HeroPanel({ isRTL }: { isRTL: boolean }) {
  return (
    <div className="relative h-full min-h-[280px] w-full overflow-hidden border-t border-zinc-800/10 bg-zinc-950 text-zinc-100 md:min-h-0 md:border-t-0 md:border-s">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 20% 20%, rgba(185,229,0,0.25), transparent 45%), linear-gradient(135deg, transparent 40%, rgba(255,255,255,0.04) 40%), repeating-linear-gradient(-12deg, transparent, transparent 11px, rgba(255,255,255,0.03) 11px, rgba(255,255,255,0.03) 12px)",
        }}
      />
      <div className="relative flex h-full flex-col justify-between p-6 sm:p-8 lg:p-10">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-medium tracking-[0.18em] text-primary uppercase">
            {isRTL ? "لوحة الاستقبال" : "Reception desk"}
          </p>
          <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-medium text-primary">
            {isRTL ? "مباشر" : "Live"}
          </span>
        </div>

        <div className="mt-8 space-y-4">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-zinc-400">
                  {isRTL ? "الزبون الحالي" : "Current customer"}
                </p>
                <p className="mt-1 font-display text-lg font-semibold">
                  {isRTL ? "محمد حسين" : "Mohammed H."}
                </p>
                <p className="mt-1 text-sm text-zinc-400" dir="ltr">
                  11-A-45231 · Camry 2020
                </p>
              </div>
              <Car className="size-5 text-primary" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-[11px] text-zinc-400">
                {isRTL ? "الخدمة" : "Service"}
              </p>
              <p className="mt-1 text-sm font-medium">
                {isRTL ? "تغيير زيت" : "Oil change"}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-[11px] text-zinc-400">
                {isRTL ? "الفاتورة" : "Invoice"}
              </p>
              <p className="mt-1 text-sm font-medium text-primary">85,000 د.ع</p>
            </div>
          </div>
        </div>

        <div className="mt-8 flex items-center gap-2 text-xs text-zinc-400">
          <Bell className="size-3.5 text-primary" />
          {isRTL
            ? "تم إرسال إشعار واتساب للزبون"
            : "WhatsApp notice sent to customer"}
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  const { t, dir } = useTranslation();
  const isRTL = dir === "rtl";

  const contactHref = process.env.NEXT_PUBLIC_CONTACT_WHATSAPP?.trim()
    ? `https://wa.me/${process.env.NEXT_PUBLIC_CONTACT_WHATSAPP.trim().replace(/\D/g, "")}`
    : "#contact";

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const steps = [
    {
      number: "01",
      title: isRTL ? "استقبل الزبون" : "Receive the customer",
      description: isRTL
        ? "سجّل السيارة والخدمة من الاستقبال بسرعة"
        : "Register the car and service from reception quickly",
      icon: Users,
    },
    {
      number: "02",
      title: isRTL ? "تابع المخزون والعمل" : "Track stock & work",
      description: isRTL
        ? "المنتجات، الفواتير، والصيانة في مكان واحد"
        : "Products, invoices, and maintenance in one place",
      icon: Package,
    },
    {
      number: "03",
      title: isRTL ? "سلّم الفاتورة" : "Deliver the invoice",
      description: isRTL
        ? "فواتير واضحة وتنبيهات واتساب للزبون"
        : "Clear invoices and WhatsApp alerts for the customer",
      icon: FileText,
    },
  ];

  const features = [
    {
      icon: Wrench,
      title: isRTL ? "استقبال وصيانة" : "Reception & service",
      description: isRTL
        ? "من دخول السيارة حتى التسليم بدون فوضى ورق"
        : "From car intake to handover without paper chaos",
    },
    {
      icon: Package,
      title: isRTL ? "مخزن عملي" : "Practical inventory",
      description: isRTL
        ? "كميات، حد أدنى، وحركات شراء بسيطة"
        : "Stock levels, minimums, and simple purchasing moves",
    },
    {
      icon: Receipt,
      title: isRTL ? "فواتير ونقطة بيع" : "Invoices & POS",
      description: isRTL
        ? "بيع كاش أو على فاتورة الورشة بنفس النظام"
        : "Cash sales or workshop invoices in one system",
    },
    {
      icon: Bell,
      title: isRTL ? "واتساب للزبون" : "Customer WhatsApp",
      description: isRTL
        ? "إشعار جاهزية أو تذكير صيانة برسالة واحدة"
        : "Ready notices or service reminders in one message",
    },
  ];

  const plans = [
    {
      name: isRTL ? "أساسي" : "Basic",
      price: isRTL ? "حسب الاتفاق" : "Custom",
      points: [
        isRTL ? "استقبال وفواتير" : "Reception & invoices",
        isRTL ? "مخزن ومنتجات" : "Inventory & products",
        isRTL ? "فرع واحد" : "One branch",
      ],
    },
    {
      name: isRTL ? "احترافي" : "Pro",
      price: isRTL ? "حسب الاتفاق" : "Custom",
      featured: true,
      points: [
        isRTL ? "كل الأساسي" : "Everything in Basic",
        isRTL ? "مشتريات وموردين" : "Purchasing & suppliers",
        isRTL ? "تقارير أوضح" : "Clearer reports",
        isRTL ? "دعم أولوية" : "Priority support",
      ],
    },
  ];

  return (
    <div
      className="relative min-h-screen bg-[#f4f5f2] text-zinc-900"
      dir={dir}
      style={{ fontFamily: "var(--font-sans)" }}
    >
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.45]"
        style={{
          backgroundImage:
            "radial-gradient(ellipse at top, rgba(185,229,0,0.12), transparent 55%), repeating-linear-gradient(0deg, transparent, transparent 47px, rgba(24,24,27,0.035) 47px, rgba(24,24,27,0.035) 48px), repeating-linear-gradient(90deg, transparent, transparent 47px, rgba(24,24,27,0.035) 47px, rgba(24,24,27,0.035) 48px)",
        }}
      />

      <header className="relative z-20 border-b border-zinc-900/8 bg-[#f4f5f2]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-zinc-900">
              <Car className="size-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">
              {isRTL ? "ورشتك" : "Warshtech"}
            </span>
          </div>
          <nav className="hidden items-center gap-7 text-sm text-zinc-600 md:flex">
            <a href="#how" className="hover:text-zinc-900">
              {isRTL ? "كيف يعمل" : "How it works"}
            </a>
            <a href="#features" className="hover:text-zinc-900">
              {isRTL ? "الميزات" : "Features"}
            </a>
            <a href="#pricing" className="hover:text-zinc-900">
              {isRTL ? "الأسعار" : "Pricing"}
            </a>
            <a href="#contact" className="hover:text-zinc-900">
              {isRTL ? "تواصل" : "Contact"}
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Button
              size="sm"
              className="bg-zinc-900 text-white hover:bg-zinc-800"
              onClick={() => scrollTo("contact")}
            >
              {isRTL ? "تواصل معنا" : "Contact us"}
            </Button>
          </div>
        </div>
      </header>

      {/* Hero: brand + one line + CTA + full-bleed panel */}
      <section className="relative z-10">
        <div className="mx-auto grid max-w-6xl overflow-hidden border-x border-zinc-900/8 md:min-h-[78vh] md:grid-cols-[1.05fr_0.95fr]">
          <div className="flex flex-col justify-center px-5 py-14 sm:px-10 lg:px-14">
            <p className="mb-5 text-xs font-semibold tracking-[0.2em] text-zinc-500 uppercase">
              {isRTL ? "نظام إدارة الورش" : "Workshop OS"}
            </p>
            <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight text-zinc-950 sm:text-6xl lg:text-7xl">
              {isRTL ? "ورشتك" : "Warshtech"}
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-zinc-600">
              {isRTL
                ? "من الاستقبال إلى التسليم — نظام واحد لورشتك."
                : "From reception to delivery — one system for your workshop."}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                size="lg"
                className="bg-primary px-7 text-zinc-900 hover:bg-primary/90"
                onClick={() => scrollTo("contact")}
              >
                <MessageCircle className="size-4" />
                {t.landing.hero.ctaSecondary}
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-zinc-300 bg-transparent"
                onClick={() => scrollTo("how")}
              >
                {t.landing.hero.ctaPrimary}
              </Button>
            </div>
          </div>
          <HeroPanel isRTL={isRTL} />
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="relative z-10 px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-14 text-center">
            <p className="text-sm font-semibold text-primary">
              {isRTL ? "بسيط وسريع" : "Simple & fast"}
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {isRTL ? "كيف يعمل؟" : "How it works?"}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-zinc-600">
              {isRTL
                ? "من الاستقبال إلى التسليم — نظام واحد لورشتك"
                : "From reception to delivery — one system for your workshop"}
            </p>
          </div>

          <div className="relative grid gap-10 md:grid-cols-3 md:gap-6">
            <div className="pointer-events-none absolute top-[2.15rem] right-[12%] left-[12%] hidden h-px bg-zinc-300 md:block" />
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.number} className="relative text-center">
                  <div className="relative z-10 mx-auto mb-5 flex size-14 items-center justify-center rounded-xl bg-primary font-display text-lg font-bold text-zinc-900 shadow-[0_0_0_8px_#f4f5f2]">
                    {step.number}
                  </div>
                  <div className="mx-auto mb-3 inline-flex rounded-lg bg-zinc-900/5 p-2.5 text-zinc-800">
                    <Icon className="size-5" />
                  </div>
                  <h3 className="font-display text-xl font-bold">
                    {step.title}
                  </h3>
                  <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-zinc-600">
                    {step.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Features */}
      <section
        id="features"
        className="relative z-10 border-y border-zinc-900/8 bg-white/60 px-5 py-20 sm:px-8"
      >
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {t.landing.features.title}
            </h2>
            <p className="mt-3 text-zinc-600">{t.landing.features.subtitle}</p>
          </div>
          <div className="grid gap-8 sm:grid-cols-2">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="flex gap-4">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary text-zinc-900">
                    <Icon className="size-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold">
                      {feature.title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-zinc-600">
                      {feature.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="relative z-10 px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 text-center">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {isRTL ? "اختر ما يناسب ورشتك" : "Pick what fits your shop"}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-zinc-600">
              {isRTL
                ? "التفعيل بعد تواصل مباشر — بدون تسجيل ذاتي من الموقع"
                : "Activation after direct contact — no self-serve signup on this site"}
            </p>
          </div>
          <div className="mx-auto grid max-w-3xl gap-5 md:grid-cols-2">
            {plans.map((plan) => (
              <div
                key={plan.name}
                className={cn(
                  "rounded-2xl border p-6",
                  plan.featured
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-900/10 bg-white",
                )}
              >
                <p className="text-sm font-medium opacity-70">{plan.name}</p>
                <p className="mt-2 font-display text-2xl font-bold">
                  {plan.price}
                </p>
                <ul className="mt-5 space-y-2.5">
                  {plan.points.map((point) => (
                    <li key={point} className="flex items-center gap-2 text-sm">
                      <CheckCircle2
                        className={cn(
                          "size-4 shrink-0",
                          plan.featured ? "text-primary" : "text-zinc-700",
                        )}
                      />
                      {point}
                    </li>
                  ))}
                </ul>
                <Button
                  className={cn(
                    "mt-6 w-full",
                    plan.featured
                      ? "bg-primary text-zinc-900 hover:bg-primary/90"
                      : "bg-zinc-900 text-white hover:bg-zinc-800",
                  )}
                  onClick={() => scrollTo("contact")}
                >
                  {isRTL ? "تواصل معنا" : "Contact us"}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="relative z-10 px-5 pb-20 sm:px-8">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl bg-zinc-950 px-6 py-14 text-center text-white sm:px-12">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            {t.landing.cta.title}
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-zinc-400">
            {t.landing.cta.subtitle}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href={contactHref}
              target={contactHref.startsWith("http") ? "_blank" : undefined}
              rel="noreferrer"
            >
              <Button
                size="lg"
                className="bg-primary px-8 text-zinc-900 hover:bg-primary/90"
              >
                <MessageCircle className="size-4" />
                {t.landing.cta.button}
              </Button>
            </a>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-zinc-900/8 px-5 py-10 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-md bg-primary text-zinc-900">
              <Car className="size-4" />
            </div>
            <span className="font-display font-bold">
              {isRTL ? "ورشتك" : "Warshtech"}
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            {new Date().getFullYear()} · {t.landing.footer.rights}
          </p>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <Globe className="size-3.5" />
            {isRTL ? "العراق" : "Iraq"}
          </div>
        </div>
      </footer>
    </div>
  );
}
