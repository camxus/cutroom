import type { Metadata, Viewport } from 'next'
import { Inter, JetBrains_Mono } from 'next/font/google'
import { UploadSidebar } from '@/components/upload-sidebar'
import { ActivityRecorder } from '@/components/activity/recorder'
import { DialogProvider } from '@/components/dialog-provider'
import { StoreProvider } from '@/lib/store'
import { PreviewProvider } from '@/components/preview/preview-context'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ShellFrame } from '@/components/shell/app-shell'
import { Providers } from '@/components/providers'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' })

export const metadata: Metadata = {
  title: 'Cutroom — Video production management',
  description:
    'Manage video jobs, shared assets, client reviews, revision limits and deliverables in one workspace.',
  generator: 'v0.app',
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#ffffff',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable} bg-background`}>
      <body className="antialiased">
        <Providers>
        <StoreProvider>
          <TooltipProvider>
            <PreviewProvider>
              <DialogProvider>
              <ActivityRecorder />
              <UploadSidebar />
              <ShellFrame>{children}</ShellFrame>
              </DialogProvider>
            </PreviewProvider>
          </TooltipProvider>
        </StoreProvider>
        </Providers>
        <Toaster position="bottom-left" />
      </body>
    </html>
  )
}
