import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import sharp from "sharp";
import fs from "fs";
import path from "path";

// OpenAI client
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Load Impact font as base64
let impactFontBase64 = "";
try {
  const impactFontPath = path.join(process.cwd(), "public", "Impact.ttf");
  if (fs.existsSync(impactFontPath)) {
    impactFontBase64 = fs.readFileSync(impactFontPath).toString("base64");
  }
} catch (e) {
  console.warn("⚠️ Could not load Impact.ttf:", e);
}

// ---------------- WATERMARK FONT (Montserrat) ----------------
let watermarkFontBase64 = "";
try {
  const watermarkFontPath = path.join(
    process.cwd(),
    "public",
    "Montserrat-SemiBoldItalic.ttf"
  );
  if (fs.existsSync(watermarkFontPath)) {
    watermarkFontBase64 = fs.readFileSync(watermarkFontPath).toString("base64");
  } else {
    console.warn("⚠️ Could not find Montserrat-SemiBoldItalic.ttf");
  }
} catch (e) {
  console.warn("⚠️ Error loading Montserrat font:", e);
}

// ------------------- POST -------------------
export async function POST(request: NextRequest) {
  try {
    let base64Image: string | null = null;
    const contentType = request.headers.get("content-type") || "";

    // JSON
    if (contentType.includes("application/json")) {
      const body = await request.json();
      base64Image = body.imageBase64;
      if (!base64Image)
        return NextResponse.json(
          { error: "imageBase64 required" },
          { status: 400 }
        );
    }
    // Multipart
    else if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const blob = formData.get("image");
      if (!(blob instanceof Blob))
        return NextResponse.json({ error: "Invalid file" }, { status: 400 });
      const buffer = Buffer.from(await blob.arrayBuffer());
      const mime = blob.type || "image/jpeg";
      base64Image = `data:${mime};base64,${buffer.toString("base64")}`;
    } else {
      return NextResponse.json(
        { error: "Unsupported content type" },
        { status: 415 }
      );
    }

    const analysis = await analyzeImageWithVision(base64Image);
    const template = await selectMemeTemplate(analysis.description);
    const captions = await generateCaptions(
      analysis.description,
      template,
      analysis
    );

    const imageUrl = await renderMemeImage(base64Image, captions);

    return NextResponse.json({
      meme: { ...captions, template, imageUrl, analysis: analysis.description },
    });
  } catch (err) {
    console.error("❌ Meme route error:", err);
    return NextResponse.json(
      { error: "Failed to generate meme" },
      { status: 500 }
    );
  }
}

// ------------------- RENDER -------------------
async function renderMemeImage(
  originalBase64: string,
  captions: { topText: string; bottomText: string }
) {
  try {
    const cleanBase64 = originalBase64.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(cleanBase64, "base64");

    const image = sharp(buffer);
    const metadata = await image.metadata();
    const width = metadata.width || 800;
    const height = metadata.height || 800;

    const maxWidth = width * 0.9;
    const fontSize = Math.max(18, Math.floor(height * 0.08));
    const strokeWidth = Math.max(4, Math.floor(fontSize * 0.12));
    const lineHeight = fontSize * 1.2;

    // Watermark settings
    const watermarkFontSize = Math.floor(height * 0.035);
    const watermarkOpacity = 0.25;

    const wrapText = (text: string, maxChars: number) => {
      const words = text.split(" ");
      const lines: string[] = [];
      let currentLine = "";

      words.forEach((word) => {
        if ((currentLine + " " + word).trim().length <= maxChars) {
          currentLine = (currentLine + " " + word).trim();
        } else {
          if (currentLine) lines.push(currentLine);
          currentLine = word;
        }
      });
      if (currentLine) lines.push(currentLine);
      return lines;
    };

    const approxCharsPerLine = Math.floor(maxWidth / (fontSize * 0.6));
    const topLines = wrapText(
      captions.topText.toUpperCase(),
      approxCharsPerLine
    );
    const bottomLines = wrapText(
      captions.bottomText.toUpperCase(),
      approxCharsPerLine
    );

    // ------------------- SVG WITH WATERMARK -------------------
    const svg = `
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <style type="text/css">
            @font-face {
              font-family: 'ImpactCustom';
              src: url("data:font/ttf;base64,${impactFontBase64}") format("truetype");
            }
            @font-face {
              font-family: 'WatermarkFont';
              src: url("data:font/ttf;base64,${watermarkFontBase64}") format("truetype");
            }
          </style>
        </defs>

        <style>
          .memeText {
            font-family: ${
              impactFontBase64
                ? "'ImpactCustom', Impact, Arial, sans-serif"
                : "Impact, Arial, sans-serif"
            };
            fill: white;
            stroke: black;
            stroke-width: ${strokeWidth}px;
            font-size: ${fontSize}px;
            font-weight: 700;
            text-anchor: middle;
            dominant-baseline: middle;
            paint-order: stroke;
          }

          .watermark {
            font-family: 'WatermarkFont', Arial, sans-serif;
            fill: white;
            opacity: ${watermarkOpacity};
            font-size: ${watermarkFontSize}px;
            font-weight: 600;
            text-anchor: middle;
          }
        </style>

        ${topLines
          .map(
            (line, i) =>
              `<text x="${width / 2}" y="${Math.floor(
                height * 0.05 + i * lineHeight
              )}" class="memeText">${escapeXml(line)}</text>`
          )
          .join("\n")}

        ${bottomLines
          .map(
            (line, i) =>
              `<text x="${width / 2}" y="${Math.floor(
                height * 0.88 + i * lineHeight
              )}" class="memeText">${escapeXml(line)}</text>`
          )
          .join("\n")}

        <!-- WATERMARK -->
        <text x="${width / 2}" y="${
      height - height * 0.04
    }" class="watermark">MemeMachine</text>
      </svg>
    `;

    const finalBuffer = await image
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
      .toBuffer();

    return `data:image/jpeg;base64,${finalBuffer.toString("base64")}`;
  } catch (err) {
    console.error("❌ Render error:", err);
    return "";
  }
}

function escapeXml(unsafe: string) {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// ------------------- TEMPLATE & CAPTIONS -------------------
async function selectMemeTemplate(prompt: string) {
  return "Generic Meme";
}

async function generateCaptions(
  prompt: string,
  template: string,
  imageAnalysis?: {
    description: string;
    emotions: string[];
    objects: string[];
  }
) {
  if (!process.env.OPENAI_API_KEY)
    return { topText: "THIS IMAGE", bottomText: "MADE ME LAUGH" };

  try {
    const systemPrompt = `You create funny, punchy meme captions.`;

    const context = imageAnalysis
      ? `
Image:
- Description: ${imageAnalysis.description}
- Emotions: ${imageAnalysis.emotions.join(", ")}
- Objects: ${imageAnalysis.objects.join(", ")}
`
      : "";

    const requestPrompt = `
Caption this meme:
${prompt}
${context}
Template: ${template}
Return JSON exactly like: { "topText": "...", "bottomText": "..." }
`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: requestPrompt },
      ],
      temperature: 0.2,
      max_tokens: 500,
      response_format: { type: "json_object" },
    });

    const captions = JSON.parse(
      response.choices[0]?.message?.content || "{}"
    );

    return {
      topText: (captions.topText || "THIS IMAGE").toUpperCase(),
      bottomText: (captions.bottomText || "MADE ME LAUGH").toUpperCase(),
    };
  } catch (err) {
    console.error("❌ Caption Agent error:", err);
    return { topText: "THIS IMAGE", bottomText: "MADE ME LAUGH" };
  }
}

// ------------------- VISION -------------------
async function analyzeImageWithVision(base64Image: string) {
  if (!process.env.OPENAI_API_KEY)
    return {
      description: "An image that could be turned into a meme",
      emotions: ["neutral"],
      objects: ["unknown"],
    };

  try {
    const mimeType =
      base64Image.split(";")[0].replace("data:", "") || "image/jpeg";
    const pureBase64 =
      base64Image.split("base64,")[1] || base64Image;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Analyze this image and return ONLY JSON with: description, emotions[], objects[]",
            },
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${pureBase64}`,
              },
            },
          ],
        },
      ],
      max_tokens: 300,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0]?.message?.content;
    const analysis = content ? JSON.parse(content) : {};

    return {
      description: analysis.description || "An image",
      emotions: analysis.emotions || ["neutral"],
      objects: analysis.objects || ["unknown"],
    };
  } catch (err) {
    console.error("❌ Vision error:", err);
    return { description: "An image", emotions: ["neutral"], objects: ["unknown"] };
  }
}
