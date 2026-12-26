import { useEffect, useState, type MouseEvent } from "react"
import { Outlet } from "react-router-dom"
import { Menu, X } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"
import { Sidebar } from "./Sidebar"

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false)

  // Close the drawer if the window grows into the desktop layout (e.g. a tablet
  // is rotated), otherwise its backdrop would stay over the page.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)")
    const onChange = () => desktop.matches && setMenuOpen(false)
    desktop.addEventListener("change", onChange)
    return () => desktop.removeEventListener("change", onChange)
  }, [])

  function closeOnLink(e: MouseEvent) {
    if ((e.target as HTMLElement).closest("a")) setMenuOpen(false)
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground lg:flex-row">
      <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-border bg-bg-secondary px-3 py-2 lg:hidden">
        <DialogPrimitive.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <DialogPrimitive.Trigger
            aria-label="Open menu"
            className="flex size-10 items-center justify-center rounded-md text-foreground hover:bg-foreground/5"
          >
            <Menu className="size-5" />
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 lg:hidden" />
            <DialogPrimitive.Content
              aria-describedby={undefined}
              onClick={closeOnLink}
              className="fixed inset-y-0 left-0 z-50 outline-none data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:animate-in data-[state=open]:slide-in-from-left lg:hidden"
            >
              <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
              <Sidebar />
              <DialogPrimitive.Close
                aria-label="Close menu"
                className="absolute top-5 right-2 flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                <X className="size-5" />
              </DialogPrimitive.Close>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
        <img src="/logo.png" alt="" className="size-7 rounded-md object-cover" />
        <span className="font-display text-sm font-semibold">Svach AI HQ</span>
      </header>

      <div className="hidden lg:flex">
        <Sidebar />
      </div>

      {/* min-w-0 lets wide tables scroll inside the page instead of stretching it. */}
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:overflow-y-auto lg:p-8">
        <Outlet />
      </main>
    </div>
  )
}
