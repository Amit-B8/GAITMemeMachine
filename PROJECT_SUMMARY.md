# GAITMemeMachine Project Summary

## What It Is
- Next.js 16 (App Router) app that turns text prompts or user images into memes via OpenAI agents and Imgflip templates. UI is built with shadcn/ui + Tailwind v4; server routes live under `app/api/*`.

## Frontend
- Entry: `app/page.tsx` renders `components/meme-generator.tsx`, which offers two tabs.
- Text mode: `components/text-prompt-mode.tsx` posts the user prompt to `/api/generate-meme/text`, shows example prompts, and enables regenerate.
- Image mode: `components/image-to-meme-mode.tsx` supports file upload or webcam capture, compresses to base64, and either calls `/api/generate-meme/image` or a random AI placeholder; tracks context for regenerate.
- Display: `components/meme-display.tsx` previews the meme (server-rendered image if available or text overlay fallback), provides download/share/TTS/read-aloud, and regenerate trigger.
- Client template cache helper: `lib/api/templates.ts` memoizes template fetches from `/api/templates` for the session.
- Client API helpers: `lib/api/generate-meme.ts` (text/image requests) and `lib/api/generate-ai-meme.ts` (local placeholder).

## Server/API
- Text-to-meme: `app/api/generate-meme/text/route.ts`
  - Agent 1: `selectMemeTemplate` fetches `/api/templates` (Imgflip) and uses GPT‑4o to pick an ID with multiple fallbacks.
  - Agent 2: `generateCaptions` prompts GPT‑4o with template metadata, few-shot examples, and optional transient template profiles; enforces JSON, uppercases, mirrors boxes, and truncates words.
  - Agent 3: `renderMemeImage` prefers Imgflip `/caption_image` when `IMGFLIP_USERNAME`/`IMGFLIP_PASSWORD` exist, otherwise returns the blank template URL for client overlay.
- Image-to-meme: `app/api/generate-meme/image/route.ts`
  - Accepts base64 or multipart uploads, analyzes with GPT‑4o Vision (`analyzeImageWithVision`) for description/emotions/objects, generates captions, and renders locally with `sharp` by compositing SVG text (Impact font + watermark) over the original image; returns a data URL.
  - Template selection stub returns a generic label; caption agent uses GPT‑4o with vision context.
- Templates: `app/api/templates/route.ts` fetches Imgflip templates, transforms them, and caches in-memory for 24h; preloads on import.
- Text-to-speech: `app/api/text-to-speech/route.ts` streams MP3 narration via `openai.audio.speech` (gpt-4o-mini-tts, “ash” voice).

## Data & Assets
- Fallback template IDs live in `data/meme-templates.json`; live templates come from Imgflip.
- Fonts for rendering: `public/Impact.ttf` for meme text and `public/Montserrat-SemiBoldItalic.ttf` for watermark (embedded base64 in the image route).

## Key Flows
- Text prompt → `/api/generate-meme/text` → template selection → GPT captions → optional Imgflip render (or template preview) → client display (download/share/TTS/regenerate).
- Image upload/webcam → `/api/generate-meme/image` → vision description → captions → local Sharp render with watermark → client display.

## Configuration
- Required: `OPENAI_API_KEY`.
- Optional: `IMGFLIP_USERNAME`, `IMGFLIP_PASSWORD` (server-side rendering), `NEXT_PUBLIC_API_URL` (override self calls).

## Tooling & Scripts
- Scripts: `npm run dev`, `npm run build`, `npm run start`, `npm run lint`.
- Dependencies highlight: `openai`, `sharp`, `@napi-rs/canvas` (unused placeholder), shadcn/ui + Radix, Tailwind v4, lucide icons, React 19/Next 16.
