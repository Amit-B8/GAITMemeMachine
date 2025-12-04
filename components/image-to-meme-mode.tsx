"use client"

import type React from "react"
import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Camera, Upload, Loader2, X } from "lucide-react"
import { generateMemeFromImage } from "@/lib/api/generate-meme"
import { generateAIMeme } from "@/lib/api/generate-ai-meme"
import type { GeneratedMeme } from "@/types/meme"
import Image from "next/image"

// Modal component for webcam preview
function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div className="bg-white p-4 rounded-lg relative max-w-lg w-full">{children}</div>
      <Button
        variant="ghost"
        className="absolute top-4 right-4 text-white"
        onClick={onClose}
      >
        <X />
      </Button>
    </div>
  )
}

// Context passed up so parent can support Regenerate
type ImageGenerationContext =
  | { mode: "image-upload"; imageBase64: string }
  | { mode: "image-random" }

interface ImageToMemeModeProps {
  onMemeGenerated: (meme: GeneratedMeme) => void
  isGenerating: boolean
  setIsGenerating: (value: boolean) => void
  onGenerationContext?: (context: ImageGenerationContext) => void
}

export function ImageToMemeMode({
  onMemeGenerated,
  isGenerating,
  setIsGenerating,
  onGenerationContext,
}: ImageToMemeModeProps) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false)
  const [isCameraActive, setIsCameraActive] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // --- Image Compression Helper ---
  const compressBase64 = async (base64: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = typeof window !== "undefined" ? new window.Image() : null
      if (!img) {
        resolve(base64)
        return
      }

      img.src = base64

      img.onload = () => {
        const canvas = document.createElement("canvas")
        const MAX = 900
        const scale = MAX / Math.max(img.width, img.height)

        canvas.width = img.width * scale
        canvas.height = img.height * scale

        const ctx = canvas.getContext("2d")
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height)

        resolve(canvas.toDataURL("image/jpeg", 0.7))
      }
    })
  }

  // Handle Enter key to generate meme
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter") {
      handleGenerate()
    }
  }

  // Upload from file
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    let file = e.target.files?.[0]
    if (!file) return

    // Block HEIC (not supported)
    const ext = file.name.toLowerCase().split(".").pop()
    if (ext === "heic" || file.type === "image/heic") {
      alert("HEIC images are not supported. Please upload JPG or PNG.")
      return
    }

    // Convert to preview
    const reader = new FileReader()
    reader.onload = (event) => {
      setSelectedImage(event.target?.result as string)
    }
    reader.readAsDataURL(file)

    // Save file for now (we will convert to base64 before sending)
    setImageFile(file)
  }

  // Open modal and start camera
  const openCameraModal = async () => {
    setIsCameraModalOpen(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        setIsCameraActive(true)
      }
    } catch (err) {
      console.error("Error accessing camera:", err)
      alert("Could not access camera. Please check permissions.")
      setIsCameraModalOpen(false)
    }
  }

  // Stop camera stream
  const stopCamera = () => {
    if (videoRef.current) {
      const stream = videoRef.current.srcObject as MediaStream
      stream?.getTracks().forEach((track) => track.stop())
      setIsCameraActive(false)
    }
    setIsCameraModalOpen(false)
  }

  // Capture photo
  const capturePhoto = () => {
    if (videoRef.current) {
      const canvas = document.createElement("canvas")
      canvas.width = videoRef.current.videoWidth
      canvas.height = videoRef.current.videoHeight
      const ctx = canvas.getContext("2d")
      ctx?.drawImage(videoRef.current, 0, 0)
      const dataUrl = canvas.toDataURL("image/jpeg")
      setSelectedImage(dataUrl)
      setImageFile(null) // We send base64 instead of a File now
    }
    stopCamera()
  }

  // Clear selected image
  const handleClearImage = () => {
    setSelectedImage(null)
    setImageFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  // Generate meme
  const handleGenerate = async () => {
    if (isGenerating) return
    setIsGenerating(true)

    try {
      let meme: GeneratedMeme

      if (selectedImage) {
        // If user uploaded or took a photo, compress + send base64
        const compressed = await compressBase64(selectedImage)

        // tell parent this was image-upload, so Regenerate can reuse it
        onGenerationContext?.({ mode: "image-upload", imageBase64: compressed })

        meme = await generateMemeFromImage(compressed)
      } else {
        // No image selected — use AI random meme generator
        // tell parent it was random
        onGenerationContext?.({ mode: "image-random" })

        meme = await generateAIMeme()
      }

      onMemeGenerated(meme)
    } catch (error) {
      console.error("Failed to generate meme:", error)
      alert("Failed to generate meme. Please try again.")
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <Card className="border-2" onKeyDown={handleKeyDown} tabIndex={0}>
      <CardHeader>
        <CardTitle className="text-2xl flex items-center gap-2">
          <Camera className="h-6 w-6 text-secondary" />
          Image to Meme Mode
        </CardTitle>
        <CardDescription className="text-base">
          Upload a photo or use your webcam to create a meme
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Image preview */}
        <div className="relative aspect-video bg-muted rounded-lg overflow-hidden flex items-center justify-center">
          {selectedImage ? (
            <>
              <Image src={selectedImage} alt="Selected" fill className="object-contain" />
              <Button
                variant="secondary"
                size="icon"
                className="absolute top-2 right-2"
                onClick={handleClearImage}
              >
                <X className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <div className="text-center p-8">
              <Upload className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">
                Upload an image or capture with webcam
              </p>
            </div>
          )}
        </div>

        {/* Upload / Webcam buttons */}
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
          >
            <Upload className="mr-2 h-5 w-5" /> Upload Image
          </Button>
          <Button
            variant="outline"
            onClick={openCameraModal}
            disabled={isGenerating || !!selectedImage}
          >
            <Camera className="mr-2 h-5 w-5" /> Use Webcam
          </Button>
        </div>

        <Button
          onClick={handleGenerate}
          disabled={isGenerating}
          className="w-full h-12 text-lg font-semibold"
        >
          {isGenerating ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Analyzing & Generating...
            </>
          ) : (
            <>
              <Camera className="mr-2 h-5 w-5" /> Generate Meme
            </>
          )}
        </Button>
      </CardContent>
      {/* Text Under the button to type enter or click button */}
      <p className="text-center text-sm text-muted-foreground">
        Press <strong>Enter</strong> to generate or <strong>Click</strong> the button above!
      </p>

      {/* Camera Modal */}
      {isCameraModalOpen && (
        <Modal onClose={stopCamera}>
          <div className="relative w-full h-[400px] bg-black rounded-lg overflow-hidden">
            <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-4">
              <Button variant="secondary" size="sm" onClick={capturePhoto}>
                Capture
              </Button>
              <Button variant="outline" size="sm" onClick={stopCamera}>
                Cancel
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  )
}
