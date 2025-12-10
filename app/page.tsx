import { MemeGenerator } from "@/components/meme-generator"

export default function HomePage() {
  return (
    <div className="relative min-h-screen flex flex-col gap-8 overflow-hidden">
      
      {/* --- BACKGROUND FX --- */}
      <div className="absolute top-[-10%] left-[-10%] w-[600px] h-[600px] bg-primary/15 rounded-full blur-[120px] -z-10" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[600px] h-[600px] bg-accent/15 rounded-full blur-[120px] -z-10" />

      {/* --- HEADER --- */}
      <header className="sticky top-0 z-50 -mt-6 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-4 border-b border-border/40 bg-background/80 backdrop-blur-xl">
        <div className="flex items-center justify-between max-w-screen-xl mx-auto">
          <div className="flex items-center gap-3">
            <div className="text-4xl hover:animate-spin hover:cursor-pointer transition-transform hover:scale-110 drop-shadow-md">
              🎭
            </div>
            
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">
              <span className="bg-gradient-to-r from-primary via-accent to-primary bg-[length:200%_auto] animate-gradient bg-clip-text text-transparent drop-shadow-sm">
                MemeMachine
              </span>
            </h1>
          </div>
          
          <div className="hidden md:flex items-center gap-2 text-sm font-bold text-primary bg-primary/5 px-4 py-1.5 rounded-full border border-primary/20 shadow-[0_0_15px_-5px_var(--primary)]">
            <span>✨ AI-Powered</span>
            <span className="text-primary/30">•</span>
            <span className="text-accent">Viral Ready 🚀</span>
          </div>
        </div>
      </header>

      {/* --- HERO TEXT --- */}
      <div className="relative z-10 text-center space-y-6 mt-12 mb-8 animate-fade-in">
        
        {/* Main Headline - ENTIRE sentence in Hawkeye Gold/Black Shimmer */}
        <h2 className="text-5xl md:text-7xl font-black tracking-tighter leading-tight pb-2">
          <span className="bg-gradient-to-r from-[#FFCD00] via-black to-[#FFCD00] bg-[length:200%_auto] animate-gradient bg-clip-text text-transparent drop-shadow-sm">
            Create Legendary Memes.
          </span>
        </h2>

        {/* Subtitle */}
        <div className="flex flex-wrap justify-center items-center gap-3 text-lg md:text-xl font-medium text-muted-foreground">
          <span className="flex items-center gap-1">
            ⚡ Instant captions
          </span>
          <span className="hidden md:block text-primary/30">•</span>
          <span className="flex items-center gap-1">
            🔥 Viral templates
          </span>
        </div>
        
      </div>

      {/* --- MAIN APP --- */}
      <section className="flex-1 animate-fade-in delay-100 mb-12">
        <div className="relative">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/10 to-accent/10 blur-3xl -z-10 transform scale-95" />
          <MemeGenerator />
        </div>
      </section>

      {/* --- FOOTER --- */}
      <footer className="mt-auto py-8 text-center border-t border-border/50 bg-card/30 backdrop-blur-sm">
        <div className="space-y-2">
          <p className="text-sm font-bold text-foreground">
            Built by <span className="text-primary">Group 18</span>
          </p>
          <p className="text-xs text-muted-foreground font-medium">
            Amit • Jet • Hana • Rawad • Garrett
          </p>
        </div>
      </footer>
    </div>
  )
}