"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TextPromptMode } from "@/components/text-prompt-mode"
import { ImageToMemeMode } from "@/components/image-to-meme-mode"
import { MemeDisplay } from "@/components/meme-display"
import type { GeneratedMeme } from "@/types/meme"
import { generateMemeFromText, generateMemeFromImage } from "@/lib/api/generate-meme"
import { generateAIMeme } from "@/lib/api/generate-ai-meme"

type LastRequest =
  | { mode: "text"; prompt: string }
  | { mode: "image-upload"; imageBase64: string }
  | { mode: "image-random" }
  | null

export function MemeGenerator() {
  const [generatedMeme, setGeneratedMeme] = useState<GeneratedMeme | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)

  // Remember how the current meme was created
  const [lastRequest, setLastRequest] = useState<LastRequest>(null)

  const handleRegenerate = async () => {
    if (!lastRequest || isGenerating) return

    setIsGenerating(true)
    try {
      let meme: GeneratedMeme

      if (lastRequest.mode === "text") {
        meme = await generateMemeFromText(lastRequest.prompt)
      } else if (lastRequest.mode === "image-upload") {
        meme = await generateMemeFromImage(lastRequest.imageBase64)
      } else {
        // image-random
        meme = await generateAIMeme()
      }

      setGeneratedMeme(meme)
    } catch (error) {
      console.error("Failed to regenerate meme:", error)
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
            onMemeGenerated={setGeneratedMeme}
            isGenerating={isGenerating}
            setIsGenerating={setIsGenerating}
            // track last text prompt for regenerate
            onPromptUsed={(prompt) => setLastRequest({ mode: "text", prompt })}
          />
        </TabsContent>

        <TabsContent value="image" className="space-y-8">
          <ImageToMemeMode
            onMemeGenerated={setGeneratedMeme}
            isGenerating={isGenerating}
            setIsGenerating={setIsGenerating}
            // track how image-mode generated the meme
            onGenerationContext={(ctx) => setLastRequest(ctx)}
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
