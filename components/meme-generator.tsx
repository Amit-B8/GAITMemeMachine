// app/components/meme-generator.tsx
"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TextPromptMode } from "@/components/text-prompt-mode"
import { ImageToMemeMode } from "@/components/image-to-meme-mode"
import { MemeDisplay } from "@/components/meme-display"
import type { GeneratedMeme } from "@/types/meme"

// reuse the same helpers you already use in the modes
import { generateMemeFromText, generateMemeFromImage } from "@/lib/api/generate-meme"
import { generateAIMeme } from "@/lib/api/generate-ai-meme"

type LastGeneration =
  | { mode: "text"; prompt: string }
  | { mode: "image"; imageBase64: string }
  | { mode: "ai" }
  | null

export function MemeGenerator() {
  const [generatedMeme, setGeneratedMeme] = useState<GeneratedMeme | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [lastGeneration, setLastGeneration] = useState<LastGeneration>(null)

  const handleRegenerate = async () => {
    if (!lastGeneration) return

    try {
      setIsGenerating(true)

      let meme: GeneratedMeme

      if (lastGeneration.mode === "text") {
        meme = await generateMemeFromText(lastGeneration.prompt)
      } else if (lastGeneration.mode === "image") {
        meme = await generateMemeFromImage(lastGeneration.imageBase64)
      } else {
        // AI random meme case (no image / no prompt)
        meme = await generateAIMeme()
      }

      setGeneratedMeme(meme)
    } catch (error) {
      console.error("Regenerate failed:", error)
      alert("Failed to regenerate meme. Please try again.")
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="max-w-6xl mx-auto">
      {/* Mode Selection */}
      <Tabs defaultValue="text" className="w-full">
        <TabsList className="grid w-full max-w-md mx-auto grid-cols-2 mb-8">
          <TabsTrigger value="text" className="text-base">
            ✍️ Text Prompt
          </TabsTrigger>
          <TabsTrigger value="image" className="text-base">
            📸 Image to Meme
          </TabsTrigger>
        </TabsList>

        <TabsContent value="text" className="space-y-8">
          <TextPromptMode
            onMemeGenerated={(meme) => {
              setGeneratedMeme(meme)
              // remember how it was generated
              // so regenerate can just call the same thing again
              // using the original prompt
              // (TextPromptMode will pass the current prompt via callback below)
            }}
            onSetLastGeneration={setLastGeneration}
            isGenerating={isGenerating}
            setIsGenerating={setIsGenerating}
          />
        </TabsContent>

        <TabsContent value="image" className="space-y-8">
          <ImageToMemeMode
            onMemeGenerated={(meme) => {
              setGeneratedMeme(meme)
            }}
            onSetLastGeneration={setLastGeneration}
            isGenerating={isGenerating}
            setIsGenerating={setIsGenerating}
          />
        </TabsContent>
      </Tabs>

      {/* Display Generated Meme */}
      {generatedMeme && (
        <div className="mt-12">
          <MemeDisplay
            meme={generatedMeme}
            onRegenerate={handleRegenerate}
            isRegenerating={isGenerating}
          />
        </div>
      )}
    </div>
  )
}
