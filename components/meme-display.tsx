"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Download, Share2, Volume2, RefreshCw, Loader2 } from "lucide-react"
import type { GeneratedMeme } from "@/types/meme"
import Image from "next/image"

interface MemeDisplayProps {
  meme: GeneratedMeme
  onRegenerate?: () => void | Promise<void>
  isRegenerating?: boolean
}

// Helper to get visible caption lines (works for both image-to-meme and text-to-meme shapes)
function getCaptionLines(meme: any): string[] {
  // Prefer explicit topText/bottomText if present (image-to-meme mode)
  const explicitLines = [meme.topText, meme.bottomText].filter(
    (line) => typeof line === "string" && line.trim().length > 0,
  )
  if (explicitLines.length > 0) return explicitLines as string[]

  // If we have a captions object (text-to-meme mode), use text0, text1, ...
  const captions = meme.captions || {}
  const keys = Object.keys(captions)
    .filter((k) => k.startsWith("text"))
    .sort((a, b) => {
      const ai = parseInt(a.replace("text", ""), 10)
      const bi = parseInt(b.replace("text", ""), 10)
      return ai - bi
    })

  const captionLines = keys
    .map((k) => captions[k])
    .filter((v) => typeof v === "string" && v.trim().length > 0)

  return captionLines
}

export function MemeDisplay({ meme, onRegenerate, isRegenerating }: MemeDisplayProps) {
  const [isPlaying, setIsPlaying] = useState(false)

  // For displaying top/bottom captions in the UI
  const captionLines = getCaptionLines(meme as any)
  const primaryTopText = captionLines[0] ?? ""
  const primaryBottomText = captionLines[1] ?? ""

  const handleReadAloud = async () => {
    const lines = getCaptionLines(meme as any)
    const textToSpeak = lines.join(". ")

    if (!textToSpeak.trim()) {
      alert("No text available to read aloud.")
      return
    }

    setIsPlaying(true)
    try {
      const response = await fetch("/api/text-to-speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textToSpeak }),
      })

      if (!response.ok) {
        console.error("TTS request failed:", response.status, response.statusText)
        alert("Text-to-speech failed. Please try again.")
        return
      }

      const audioBlob = await response.blob()
      const audioUrl = URL.createObjectURL(audioBlob)
      const audio = new Audio(audioUrl)

      audio.onended = () => {
        URL.revokeObjectURL(audioUrl)
        setIsPlaying(false)
      }
      audio.onerror = () => {
        URL.revokeObjectURL(audioUrl)
        setIsPlaying(false)
      }

      await audio.play()
    } catch (error) {
      console.error("TTS failed:", error)
      alert("Text-to-speech failed. Please try again.")
      setIsPlaying(false)
    }
  }

  const handleDownload = async () => {
    try {
      if (!meme.imageUrl) {
        alert("No image available to download yet.")
        return
      }

      const response = await fetch(meme.imageUrl)
      if (!response.ok) {
        throw new Error("Failed to fetch image")
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)

      const link = document.createElement("a")
      link.href = url
      link.download = `meme-${Date.now()}.png`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      URL.revokeObjectURL(url)
    } catch (error) {
      console.error("Download failed:", error)
      alert("Failed to download meme. Please try again.")
    }
  }

  const handleShare = async () => {
    try {
      if (!meme.imageUrl) {
        alert("No image available to share yet.")
        return
      }

      const response = await fetch(meme.imageUrl)
      if (!response.ok) {
        throw new Error("Failed to fetch image for sharing")
      }

      const blob = await response.blob()
      const file = new File(
        [blob],
        `meme-${Date.now()}.png`,
        { type: blob.type || "image/png" },
      )

      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "Check out this meme!",
          text: captionLines.join(" - "),
        })
      } else if (navigator.share) {
        // Fallback: share without file if file-sharing isn't supported
        await navigator.share({
          title: "Check out this meme!",
          text: captionLines.join(" - "),
          url: window.location.href,
        })
      } else {
        alert("Sharing files is not supported on this device/browser.")
      }
    } catch (error) {
      console.error("Share failed:", error)
      alert("Failed to share meme. Please try again.")
    }
  }

  return (
    <Card className="border-2">
      <CardHeader>
        <CardTitle className="text-2xl flex items-center justify-between">
          <span>Your Meme is Ready! 🎉</span>
          <Badge variant="secondary" className="text-sm">
            {/* templateName for text-to-meme, template for image-to-meme */}
            {(meme as any).templateName || (meme as any).template || "Meme"}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Meme Preview */}
        <div className="relative aspect-square max-w-lg mx-auto bg-card rounded-lg overflow-hidden border-2 border-border">
          {meme.imageUrl ? (
            <Image
              src={meme.imageUrl || "/placeholder.svg"}
              alt="Generated meme"
              fill
              className="object-contain"
            />
          ) : (
            // Placeholder meme display
            <div className="w-full h-full flex flex-col items-center justify-between p-8 bg-muted">
              <div className="text-3xl font-black text-center text-foreground drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] uppercase">
                {primaryTopText}
              </div>
              <div className="text-3xl font-black text-center text-foreground drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] uppercase">
                {primaryBottomText}
              </div>
            </div>
          )}
        </div>

        {/* Caption Text */}
        <div className="space-y-2 text-center">
          <p className="text-2xl font-bold text-foreground">{primaryTopText}</p>
          <p className="text-2xl font-bold text-foreground">{primaryBottomText}</p>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Button
            variant="outline"
            onClick={handleReadAloud}
            disabled={isPlaying}
            className="h-12 bg-transparent"
          >
            {isPlaying ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Volume2 className="mr-2 h-4 w-4" />
            )}
            Read Aloud
          </Button>
          <Button
            variant="outline"
            onClick={handleDownload}
            className="h-12 bg-transparent"
          >
            <Download className="mr-2 h-4 w-4" />
            Download
          </Button>
          <Button
            variant="outline"
            onClick={handleShare}
            className="h-12 bg-transparent"
          >
            <Share2 className="mr-2 h-4 w-4" />
            Share
          </Button>
          <Button
            variant="outline"
            className="h-12 bg-transparent"
            onClick={onRegenerate}
            disabled={!onRegenerate || isRegenerating}
          >
            {isRegenerating ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Regenerate
          </Button>
        </div>

        {/* AI Analysis Info */}
        {(meme as any).analysis && (
          <div className="bg-muted rounded-lg p-4 text-sm">
            <p className="font-semibold mb-2">AI Analysis:</p>
            <p className="text-muted-foreground">{(meme as any).analysis}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
