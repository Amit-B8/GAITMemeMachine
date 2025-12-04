"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Sparkles, Loader2 } from "lucide-react"
import { generateMemeFromText } from "@/lib/api/generate-meme"
import type { GeneratedMeme } from "@/types/meme"

interface TextPromptModeProps {
  onMemeGenerated: (meme: GeneratedMeme) => void
  isGenerating: boolean
  setIsGenerating: (value: boolean) => void
  // NEW: used so parent can support Regenerate
  onPromptUsed?: (prompt: string) => void
}

export function TextPromptMode({
  onMemeGenerated,
  isGenerating,
  setIsGenerating,
  onPromptUsed,
}: TextPromptModeProps) {
  const [prompt, setPrompt] = useState("")

  // ENTER TO GENERATE
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleGenerate()
    }
  }

  const handleGenerate = async () => {
    if (!prompt.trim() || isGenerating) return

    setIsGenerating(true)

    // let parent know which prompt was used (for regenerate)
    onPromptUsed?.(prompt)

    try {
      const meme = await generateMemeFromText(prompt)
      onMemeGenerated(meme)
    } catch (error) {
      console.error("Failed to generate meme:", error)
      alert("Failed to generate meme. Please try again.")
    } finally {
      setIsGenerating(false)
    }
  }

  const examplePrompts = [
    "My roommate eating my food again",
    "When the professor says the exam is easy",
    "Trying to debug code at 3am",
    "Monday morning meetings",
  ]

  return (
    <Card className="border-2">
      <CardHeader>
        <CardTitle className="text-2xl flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-primary" />
          Text Prompt Mode
        </CardTitle>
        <CardDescription className="text-base">
          Describe a scenario and let AI create the perfect meme
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="space-y-3">
          <label htmlFor="prompt" className="text-sm font-medium">
            What's your meme about?
          </label>

          {/* Text Input */}
          <Textarea
            id="prompt"
            placeholder="e.g., my roommate eating my food again"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown} // ENTER support
            className="min-h-32 text-base resize-none"
            disabled={isGenerating}
          />
        </div>

        {/* Example prompts */}
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Try these examples:</p>
          <div className="flex flex-wrap gap-2">
            {examplePrompts.map((example) => (
              <Button
                key={example}
                variant="outline"
                size="sm"
                onClick={() => setPrompt(example)}
                disabled={isGenerating}
                className="text-xs"
              >
                {example}
              </Button>
            ))}
          </div>
        </div>

        {/* Generate button */}
        <Button
          onClick={handleGenerate}
          disabled={!prompt.trim() || isGenerating}
          className="w-full h-12 text-lg font-semibold"
          size="lg"
        >
          {isGenerating ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Generating Meme...
            </>
          ) : (
            <>
              <Sparkles className="mr-2 h-5 w-5" />
              Generate Meme
            </>
          )}
        </Button>
      </CardContent>
      {/* Text Under the button to type enter or click button */}
      <p className="text-center text-sm text-muted-foreground">
        Press <strong>Enter</strong> to generate or <strong>Click</strong> the button above!
      </p>
    </Card>
  )
}
