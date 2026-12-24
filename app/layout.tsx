import type { Metadata, Viewport } from 'next'
import { Inter, JetBrains_Mono } from 'next/font/google'
import { UploadSidebar } from '@/components/upload-sidebar'
import { DialogProvider } from '@/components/dialog-provider'
import { PreviewProvider } from '@/components/preview/preview-context'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ShellFrame } from '@/components/shell/app-shell'
import { Providers } from '@/components/providers'
import { UpgradeDialog } from '@/components/billing/upgrade-dialog'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' })

export const metadata: Metadata = {
  title: 'cutONE — Video production management',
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
          <TooltipProvider>
            <PreviewProvider>
              <DialogProvider>
              <UploadSidebar />
              <UpgradeDialog />
              <ShellFrame>{children}</ShellFrame>
              </DialogProvider>
            </PreviewProvider>
          </TooltipProvider>
        </Providers>
        <Toaster position="top-center" />
      </body>
    </html>
  )
}
