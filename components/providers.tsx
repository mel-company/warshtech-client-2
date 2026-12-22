'use client'

import * as React from 'react'
import { ThemeProvider as NextThemesProvider } from 'next-themes'
import { TranslationProvider } from '@/lib/i18n'
import { AuthProvider } from '@/lib/auth'
import { RealtimeProvider } from '@/lib/realtime'
import { Toaster } from 'sonner'

function clearStaleFirebaseWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) {
      const scriptUrl =
        registration.active?.scriptURL ||
        registration.waiting?.scriptURL ||
        registration.installing?.scriptURL ||
        "";
      if (scriptUrl.includes("firebase-messaging-sw")) {
        void registration.unregister();
      }
    }
  });
}

export function Providers({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    clearStaleFirebaseWorker();
  }, []);

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <TranslationProvider>
        <AuthProvider>
          <RealtimeProvider>
            {children}
          </RealtimeProvider>
          <Toaster
            position="top-center" 
            richColors 
            closeButton
            dir="rtl"
            toastOptions={{
              className: 'font-sans',
            }}
          />
        </AuthProvider>
      </TranslationProvider>
    </NextThemesProvider>
  )
}
