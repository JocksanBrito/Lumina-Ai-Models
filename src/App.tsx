import React, { useState, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { Camera, Loader2, Sparkles, RefreshCw, Download, ShieldCheck, Key } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Extend window interface for AI Studio API key selection
declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

const DEFAULT_PROMPT = "A candid, non-professional smartphone photo of a 25-year-old woman with natural wavy brown hair. Medium shot showing head and upper body. The image has the raw quality of a personal snapshot, with natural skin texture, slight imperfections, and zero digital smoothing. No studio lighting; instead, use flat, everyday indoor lighting that creates a realistic, non-idealized look. She is wearing a simple cotton t-shirt. The background is a normal, cluttered living room, slightly out of focus. Absolutely no 3D rendering, no Pixar or Disney style, no smooth plastic skin, no cinematic glow. This is a real, unedited photograph with natural film grain and authentic human features. 4k resolution, raw photo style.";

export default function App() {
  const [image, setImage] = useState<string | null>(null);
  const [refImage, setRefImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [provider, setProvider] = useState<'gemini' | 'openai'>('gemini');
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    checkApiKey();
  }, []);

  const handleRefImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setRefImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const checkApiKey = async () => {
    try {
      const selected = await window.aistudio.hasSelectedApiKey();
      setHasKey(selected);
    } catch (e) {
      console.error("Error checking API key:", e);
      setHasKey(false);
    }
  };

  const handleSelectKey = async () => {
    try {
      await window.aistudio.openSelectKey();
      setHasKey(true);
    } catch (e) {
      console.error("Error opening key selector:", e);
    }
  };

  const generateImage = async (isRefining = false) => {
    if (provider === 'gemini' && !hasKey) {
      handleSelectKey();
      return;
    }

    setLoading(true);
    setError(null);
    
    try {
      if (provider === 'openai') {
        const response = await fetch('/api/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, provider: 'openai' }),
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to generate with OpenAI");
        setImage(data.imageUrl);
      } else {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        
        const parts: any[] = [{ text: prompt }];
        
        // Add reference image if provided
        if (refImage) {
          const base64Data = refImage.split(',')[1];
          const mimeType = refImage.split(';')[0].split(':')[1];
          parts.unshift({
            inlineData: {
              data: base64Data,
              mimeType: mimeType
            }
          });
          parts.push({ text: "Use the provided image as a strict reference for realism. The output must look like a real, unedited photograph. Avoid all digital smoothing, artificial shine, or stylized 'Disney' aesthetics. Focus on raw human features and natural lighting." });
        }

        // If refining, add the current image as context
        if (isRefining && image) {
          const base64Data = image.split(',')[1];
          const mimeType = image.split(';')[0].split(':')[1];
          parts.push({
            inlineData: {
              data: base64Data,
              mimeType: mimeType
            }
          });
          parts.push({ text: "The previous result looks too much like a 3D render or a Disney character. It is too smooth and artificial. Analyze the provided image and generate a new version that is a RAW, CANDID PHOTOGRAPH. Add natural skin texture, pores, and slight imperfections. Remove all 'cinematic' glows and digital smoothing. The goal is a real person's snapshot, not a stylized artwork." });
        }

        const response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-image-preview',
          contents: {
            parts: parts,
          },
          config: {
            imageConfig: {
              aspectRatio: "1:1",
              imageSize: "2K"
            },
          },
        });

        let foundImage = false;
        for (const part of response.candidates?.[0]?.content?.parts || []) {
          if (part.inlineData) {
            const base64Data = part.inlineData.data;
            setImage(`data:image/png;base64,${base64Data}`);
            foundImage = true;
            break;
          }
        }

        if (!foundImage) {
          throw new Error("No image was generated in the response.");
        }
      }
    } catch (err: any) {
      console.error("Generation error:", err);
      if (err.message?.includes("Requested entity was not found")) {
        setHasKey(false);
        setError("API Key session expired. Please re-select your key.");
      } else {
        setError(err.message || "Failed to generate image. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const downloadImage = () => {
    if (!image) return;
    const link = document.createElement('a');
    link.href = image;
    link.download = `lumina-portrait-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (hasKey === false) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 font-sans">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl"
        >
          <div className="w-16 h-16 bg-zinc-800 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Key className="w-8 h-8 text-zinc-400" />
          </div>
          <h1 className="text-3xl font-light tracking-tight">Lumina Studio</h1>
          <p className="text-zinc-400 text-sm leading-relaxed">
            To access high-definition portrait generation, please select a valid Google Cloud API key with billing enabled.
          </p>
          <button
            onClick={handleSelectKey}
            className="w-full py-4 bg-white text-black rounded-full font-medium hover:bg-zinc-200 transition-colors flex items-center justify-center gap-2"
          >
            Select API Key
          </button>
          <a 
            href="https://ai.google.dev/gemini-api/docs/billing" 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-xs text-zinc-500 hover:text-zinc-300 underline"
          >
            Learn about billing & API keys
          </a>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white font-sans selection:bg-white selection:text-black">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-black/50 backdrop-blur-xl border-bottom border-white/5">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center">
              <Camera className="w-5 h-5 text-black" />
            </div>
            <span className="text-xl font-light tracking-widest uppercase">Lumina</span>
          </div>
          <div className="flex items-center gap-6">
            <span className="text-[10px] uppercase tracking-[0.2em] text-white/40 font-medium hidden sm:block">
              Professional Grade AI
            </span>
            <button 
              onClick={() => setHasKey(false)}
              className="p-2 hover:bg-white/10 rounded-full transition-colors"
              title="Change API Key"
            >
              <Key className="w-4 h-4 text-white/60" />
            </button>
          </div>
        </div>
      </header>

      <main className="pt-32 pb-20 px-6 max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 items-start">
        {/* Left Column: Controls */}
        <div className="space-y-12">
          <div className="space-y-4">
            <h2 className="text-5xl font-light tracking-tight leading-[1.1]">
              Crafting Digital <br />
              <span className="italic serif text-white/60">Perfection</span>
            </h2>
            <p className="text-white/40 max-w-md text-lg font-light leading-relaxed">
              Experience the next generation of AI portraiture. High-fidelity, 
              studio-quality results with a single prompt.
            </p>
          </div>

          <div className="space-y-8">
            <div className="flex gap-4 p-1 bg-white/5 rounded-2xl border border-white/10 w-fit">
              <button
                onClick={() => setProvider('gemini')}
                className={`px-6 py-2 rounded-xl text-xs font-medium transition-all ${provider === 'gemini' ? 'bg-white text-black shadow-lg' : 'text-white/40 hover:text-white/60'}`}
              >
                Gemini 3.1
              </button>
              <button
                onClick={() => setProvider('openai')}
                className={`px-6 py-2 rounded-xl text-xs font-medium transition-all ${provider === 'openai' ? 'bg-white text-black shadow-lg' : 'text-white/40 hover:text-white/60'}`}
              >
                DALL-E 3
              </button>
            </div>

            <div className="space-y-3">
              <label className="text-[11px] uppercase tracking-widest text-white/30 font-semibold">
                Reference Image (Optional)
              </label>
              <div className="flex items-center gap-4">
                <label className="flex-1 flex flex-col items-center justify-center h-32 border-2 border-dashed border-white/10 rounded-2xl hover:bg-white/5 transition-colors cursor-pointer relative overflow-hidden">
                  {refImage ? (
                    <img src={refImage} className="w-full h-full object-cover opacity-50" />
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <Download className="w-6 h-6 text-white/20 rotate-180" />
                      <span className="text-[10px] text-white/40 uppercase tracking-widest">Upload Reference</span>
                    </div>
                  )}
                  <input type="file" className="hidden" onChange={handleRefImageUpload} accept="image/*" />
                </label>
                {refImage && (
                  <button 
                    onClick={() => setRefImage(null)}
                    className="p-3 bg-red-500/10 text-red-400 rounded-xl hover:bg-red-500/20 transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-[11px] uppercase tracking-widest text-white/30 font-semibold">
                Portrait Specification
              </label>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="w-full h-32 bg-white/5 border border-white/10 rounded-2xl p-6 text-sm font-light leading-relaxed focus:outline-none focus:border-white/30 transition-colors resize-none"
                placeholder="Describe the portrait details..."
              />
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <button
                  onClick={() => generateImage(false)}
                  disabled={loading}
                  className="flex-1 py-5 bg-white text-black rounded-full font-medium hover:bg-zinc-200 transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed group"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Sparkles className="w-5 h-5 group-hover:scale-110 transition-transform" />
                  )}
                  {loading ? 'Developing...' : 'Capture Portrait'}
                </button>
                
                <button
                  onClick={() => setPrompt(DEFAULT_PROMPT)}
                  className="px-8 py-5 border border-white/10 rounded-full hover:bg-white/5 transition-colors flex items-center justify-center gap-2 text-white/60"
                >
                  <RefreshCw className="w-4 h-4" />
                  Reset
                </button>
              </div>

              {image && (
                <button
                  onClick={() => generateImage(true)}
                  disabled={loading}
                  className="w-full py-4 border border-amber-500/30 text-amber-500/80 rounded-full font-medium hover:bg-amber-500/10 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  Analyze & Refine Current Result
                </button>
              )}
            </div>

            {error && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs flex items-center gap-3"
              >
                <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
                {error}
              </motion.div>
            )}
          </div>

          <div className="pt-8 border-t border-white/10 grid grid-cols-3 gap-8">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-white/30 mb-1">Resolution</div>
              <div className="text-sm font-mono">2048 x 2048</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-white/30 mb-1">Aperture</div>
              <div className="text-sm font-mono">f/1.8 (Sim)</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-white/30 mb-1">Model</div>
              <div className="text-sm font-mono">3.1 Flash</div>
            </div>
          </div>
        </div>

        {/* Right Column: Preview */}
        <div className="sticky top-32">
          <div className="relative aspect-square w-full bg-zinc-900 rounded-[32px] overflow-hidden border border-white/5 group shadow-2xl">
            <AnimatePresence mode="wait">
              {image ? (
                <motion.div
                  key="image"
                  initial={{ opacity: 0, scale: 1.05 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-full h-full relative"
                >
                  <img 
                    src={image} 
                    alt="AI Generated Portrait" 
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 flex items-end p-8">
                    <button
                      onClick={downloadImage}
                      className="w-full py-4 bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl flex items-center justify-center gap-3 hover:bg-white/20 transition-all"
                    >
                      <Download className="w-5 h-5" />
                      Save Masterpiece
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="placeholder"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="w-full h-full flex flex-col items-center justify-center p-12 text-center space-y-6"
                >
                  <div className="w-24 h-24 border border-white/10 rounded-full flex items-center justify-center relative">
                    <Camera className="w-8 h-8 text-white/20" />
                    {loading && (
                      <motion.div 
                        className="absolute inset-0 border-2 border-white border-t-transparent rounded-full"
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                      />
                    )}
                  </div>
                  <div className="space-y-2">
                    <p className="text-white/40 font-light">
                      {loading ? 'Processing neural layers...' : 'Awaiting your creative direction'}
                    </p>
                    <p className="text-[10px] uppercase tracking-[0.3em] text-white/20">
                      Studio Ready
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Status Indicators */}
            <div className="absolute top-6 left-6 flex items-center gap-2 px-3 py-1.5 bg-black/40 backdrop-blur-md border border-white/10 rounded-full">
              <div className={`w-1.5 h-1.5 rounded-full ${loading ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
              <span className="text-[10px] uppercase tracking-widest font-medium text-white/80">
                {loading ? 'Developing' : 'Ready'}
              </span>
            </div>
            
            <div className="absolute top-6 right-6 px-3 py-1.5 bg-black/40 backdrop-blur-md border border-white/10 rounded-full flex items-center gap-2">
              <ShieldCheck className="w-3 h-3 text-white/60" />
              <span className="text-[10px] uppercase tracking-widest font-medium text-white/60">
                Verified
              </span>
            </div>
          </div>

          {/* Metadata Footer */}
          <div className="mt-8 flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-white/20 font-medium px-4">
            <span>© 2026 Lumina Studio</span>
            <span>Neural Engine v3.1</span>
            <span>Latent Space: 1K</span>
          </div>
        </div>
      </main>

      {/* Background Atmosphere */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] right-[-10%] w-[50%] h-[50%] bg-white/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-white/5 blur-[100px] rounded-full" />
      </div>
    </div>
  );
}
