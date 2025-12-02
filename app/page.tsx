import { MemeGenerator } from "@/components/meme-generator"

export default function HomePage() {
  return (
    <main className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="text-4xl font-black text-primary">🎭</div>
              <h1 className="text-3xl font-black tracking-tight text-foreground">MemeMachine</h1>
            </div>
            <p className="text-sm text-muted-foreground hidden md:block">AI-Powered Meme Generation</p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-8">
        <MemeGenerator />
      </div>

      {/* Footer */}
      <footer className="border-t border-border mt-16 py-8">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p>Built by Group 18: Amit, Jet, Hana, Rawad, Garrett</p>
          <p className="mt-2">Powered by GPT-4o, DALL·E, and Nano Banana</p>
        </div>
      </footer>
    </main>
  )
}
