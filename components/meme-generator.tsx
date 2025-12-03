"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TextPromptMode } from "@/components/text-prompt-mode"
import { ImageToMemeMode } from "@/components/image-to-meme-mode"
import { MemeDisplay } from "@/components/meme-display"
import type { GeneratedMeme } from "@/types/meme"

export function MemeGenerator() {
  const [generatedMeme, setGeneratedMeme] = useState<GeneratedMeme | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)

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
          />
        </TabsContent>

        <TabsContent value="image" className="space-y-8">
          <ImageToMemeMode
            onMemeGenerated={setGeneratedMeme}
            isGenerating={isGenerating}
            setIsGenerating={setIsGenerating}
          />
        </TabsContent>
      </Tabs>

      {/* Display Generated Meme */}
      {generatedMeme && (
        <div className="mt-12">
          <MemeDisplay meme={generatedMeme} />
        </div>
      )}
    </div>
  )
}
