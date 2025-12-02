"use client"

import type React from "react"

import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Camera, Upload, Loader2, X } from "lucide-react"
import { generateMemeFromImage } from "@/lib/api/generate-meme"
import type { GeneratedMeme } from "@/types/meme"
import Image from "next/image"

interface ImageToMemeModeProps {
  onMemeGenerated: (meme: GeneratedMeme) => void
  isGenerating: boolean
  setIsGenerating: (value: boolean) => void
}

export function ImageToMemeMode({ onMemeGenerated, isGenerating, setIsGenerating }: ImageToMemeModeProps) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isCameraActive, setIsCameraActive] = useState(false)

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setImageFile(file)
      const reader = new FileReader()
      reader.onload = (event) => {
        setSelectedImage(event.target?.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleCameraCapture = async () => {
    if (!isCameraActive) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true })
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          setIsCameraActive(true)
        }
      } catch (error) {
        console.error("Error accessing camera:", error)
        alert("Could not access camera. Please check permissions.")
      }
    } else {
      // Capture photo from video
      if (videoRef.current) {
        const canvas = document.createElement("canvas")
        canvas.width = videoRef.current.videoWidth
        canvas.height = videoRef.current.videoHeight
        const ctx = canvas.getContext("2d")
        ctx?.drawImage(videoRef.current, 0, 0)

        canvas.toBlob((blob) => {
          if (blob) {
            const file = new File([blob], "camera-capture.jpg", { type: "image/jpeg" })
            setImageFile(file)
            setSelectedImage(canvas.toDataURL())

            // Stop camera
            const stream = videoRef.current?.srcObject as MediaStream
            stream?.getTracks().forEach((track) => track.stop())
            setIsCameraActive(false)
          }
        }, "image/jpeg")
      }
    }
  }

  const handleClearImage = () => {
    setSelectedImage(null)
    setImageFile(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
    // Stop camera if active
    if (isCameraActive && videoRef.current) {
      const stream = videoRef.current.srcObject as MediaStream
      stream?.getTracks().forEach((track) => track.stop())
      setIsCameraActive(false)
    }
  }

  const handleGenerate = async () => {
    if (!imageFile || isGenerating) return

    setIsGenerating(true)
    try {
      const meme = await generateMemeFromImage(imageFile)
      onMemeGenerated(meme)
    } catch (error) {
      console.error("Failed to generate meme:", error)
      alert("Failed to generate meme. Please try again.")
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <Card className="border-2">
      <CardHeader>
        <CardTitle className="text-2xl flex items-center gap-2">
          <Camera className="h-6 w-6 text-secondary" />
          Image to Meme Mode
        </CardTitle>
        <CardDescription className="text-base">Upload a photo or use your webcam to create a meme</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Image Preview or Camera */}
        <div className="relative aspect-video bg-muted rounded-lg overflow-hidden flex items-center justify-center">
          {isCameraActive ? (
            <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
          ) : selectedImage ? (
            <>
              <Image src={selectedImage || "/placeholder.svg"} alt="Selected image" fill className="object-contain" />
              <Button variant="secondary" size="icon" className="absolute top-2 right-2" onClick={handleClearImage}>
                <X className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <div className="text-center p-8">
              <Upload className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">Upload an image or capture with webcam</p>
            </div>
          )}
        </div>

        {/* Upload/Camera Controls */}
        <div className="grid grid-cols-2 gap-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
            disabled={isGenerating || isCameraActive}
          />
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={isGenerating || isCameraActive}
            className="h-12"
          >
            <Upload className="mr-2 h-5 w-5" />
            Upload Image
          </Button>
          <Button
            variant="outline"
            onClick={handleCameraCapture}
            disabled={isGenerating || !!selectedImage}
            className="h-12 bg-transparent"
          >
            <Camera className="mr-2 h-5 w-5" />
            {isCameraActive ? "Capture Photo" : "Use Webcam"}
          </Button>
        </div>

        <Button
          onClick={handleGenerate}
          disabled={!selectedImage || isGenerating}
          className="w-full h-12 text-lg font-semibold"
          size="lg"
        >
          {isGenerating ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Analyzing & Generating...
            </>
          ) : (
            <>
              <Camera className="mr-2 h-5 w-5" />
              Generate Meme
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  )
}
