export interface GeneratedMeme {
  topText: string
  bottomText: string
  template: string
  imageUrl?: string
  analysis?: string
}

export interface MemeTemplate {
  id: string
  name: string
  imageUrl: string
  category: string
  tags: string[]
}
