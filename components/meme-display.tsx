// app/components/meme-display.tsx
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

export function MemeDisplay({ meme, onRegenerate, isRegenerating }: MemeDisplayProps) {
  const [isPlaying, setIsPlaying] = useState(false)

  const handleReadAloud = async () => {
    setIsPlaying(true)
    try {
      const response = await fetch("/api/text-to-speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: `${meme.topText}. ${meme.bottomText}` }),
      })

      if (response.ok) {
        const audioBlob = await response.blob()
        const audioUrl = URL.createObjectURL(audioBlob)
        const audio = new Audio(audioUrl)
        audio.play()
        audio.onended = () => setIsPlaying(false)
      } else {
        throw new Error("TTS request failed")
      }
    } catch (error) {
      console.error("TTS failed:", error)
      alert("Text-to-speech failed. Please try again.")
    } finally {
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

  const handleShare = () => {
    if (navigator.share) {
      navigator
        .share({
          title: "Check out this meme!",
          text: `${meme.topText} - ${meme.bottomText}`,
          url: window.location.href,
        })
        .catch(console.error)
    } else {
      alert("Share functionality coming soon!")
    }
  }

  return (
    <Card className="border-2">
      <CardHeader>
        <CardTitle className="text-2xl flex items-center justify-between">
          <span>Your Meme is Ready! 🎉</span>
          <Badge variant="secondary" className="text-sm">
            {meme.template}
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
            <div className="w-full h-full flex flex-col items-center justify-between p-8 bg-muted">
              <div className="text-3xl font-black text-center text-foreground drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] uppercase">
                {meme.topText}
              </div>
              <div className="text-3xl font-black text-center text-foreground drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] uppercase">
                {meme.bottomText}
              </div>
            </div>
          )}
        </div>

        {/* Caption Text */}
        <div className="space-y-2 text-center">
          <p className="text-2xl font-bold text-foreground">{meme.topText}</p>
          <p className="text-2xl font-bold text-foreground">{meme.bottomText}</p>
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
            onClick={onRegenerate}
            disabled={isRegenerating || !onRegenerate}
            className="h-12 bg-transparent"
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
        {meme.analysis && (
          <div className="bg-muted rounded-lg p-4 text-sm">
            <p className="font-semibold mb-2">AI Analysis:</p>
            <p className="text-muted-foreground">{meme.analysis}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
