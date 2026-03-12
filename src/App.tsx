import React, { useState, useEffect } from 'react';
import { Settings, MessageSquare, Download, Send, Sparkles, Key, Box, LayoutTemplate, FileText, ChevronRight, Edit3, Plus, Link, Loader2, Dices, RefreshCw, Pin, Wand2, X, ArrowLeft, Copy } from 'lucide-react';
import pptxgen from "pptxgenjs";

interface Slide {
  id: string;
  title: string;
  bullets: string[];
  notes: string;
  pinned?: boolean;
}

interface Message {
  id: string;
  role: 'user' | 'ai';
  content: string;
}

interface StyleTag {
  category: string;
  text: string;
  pinned: boolean;
  isCustom?: boolean;
}

const STYLE_POOLS = {
  visual: ['極簡留白', '賽博龐克', '手繪塗鴉', '企業標準', '復古報紙風', '暗黑科技', '馬卡龍色系', '霓虹漸層', '扁平化設計', '雜誌排版', '日系無印風', '美式漫畫風'],
  tone: ['嚴肅專業', '幽默風趣', '熱情激昂', '溫和親切', '冷靜客觀', '充滿哲理', '前衛大膽', '平易近人', '權威感', '感性訴求', '諷刺犀利', '溫馨感人'],
  purpose: ['投資人募資', '內部工作匯報', '產品發布會', '教育訓練', '技術研討會', '年終總結', '創意提案', '客戶銷售', '學術防禦', '社群分享', 'TED演講', '脫口秀'],
  feature: ['節奏緊湊', '故事敘述', '數據導向', '大量圖表', '互動提問', '金句連發', '痛點放大', '極致對比', '情境模擬', '引經據典']
};

const PROMPT_POOL = [
  '讓整體的語氣更專業一點', 
  '幫我加一頁總結與呼籲行動', 
  '你覺得這份簡報還缺了什麼？',
  '把重點縮短，條列式更精簡', 
  '給我一個吸引人的開場白故事', 
  '把內容改成適合給非技術人員聽',
  '幫我加上具體的數據或案例', 
  '增加一頁 Q&A 預期問題清單',
  '讓標題更吸睛一點'
];

export default function App() {
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('https://models.inference.ai.azure.com/chat/completions');
  const [selectedModel, setSelectedModel] = useState('github/gpt-5-mini');
  const [topic, setTopic] = useState('');
  const [presentationTitle, setPresentationTitle] = useState('Untitled Presentation');
  const [slides, setSlides] = useState<Slide[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    { id: '1', role: 'ai', content: '你好！我是你的簡報小幫手。請在左側設定區輸入你的 GitHub Models API Key，然後在右側輸入主題，我們就可以開始了！' }
  ]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isChatting, setIsChatting] = useState(false);
  const [view, setView] = useState<'home' | 'preview'>('home');

  // Edit Slide State
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Slide | null>(null);

  // Style and Suggestions State
  const [styleTags, setStyleTags] = useState<StyleTag[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isGeneratingSuggestions, setIsGeneratingSuggestions] = useState(false);
  const [customTagInput, setCustomTagInput] = useState('');

  useEffect(() => {
    rollStyle();
    rollSuggestions();
  }, []);

  const rollStyle = () => {
    setStyleTags(prev => {
      const newTags: StyleTag[] = [];
      const customTags = prev.filter(t => t.isCustom);
      newTags.push(...customTags);

      (Object.keys(STYLE_POOLS) as Array<keyof typeof STYLE_POOLS>).forEach(cat => {
        const existing = prev.find(t => t.category === cat);
        if (existing && existing.pinned) {
          newTags.push(existing);
        } else {
          const pool = STYLE_POOLS[cat as keyof typeof STYLE_POOLS];
          const randomText = pool[Math.floor(Math.random() * pool.length)];
          newTags.push({ category: cat, text: randomText, pinned: false });
        }
      });
      return newTags;
    });
  };

  const togglePin = (category: string) => {
    setStyleTags(prev => prev.map(t => t.category === category ? { ...t, pinned: !t.pinned } : t));
  };

  const handleAddCustomTag = () => {
    if (!customTagInput.trim()) return;
    setStyleTags(prev => [
      ...prev,
      { category: `custom-${Date.now()}`, text: customTagInput.trim(), pinned: true, isCustom: true }
    ]);
    setCustomTagInput('');
  };

  const removeCustomTag = (category: string) => {
    setStyleTags(prev => prev.filter(t => t.category !== category));
  };

  const getStyleDescription = (tags: StyleTag[]) => {
    const v = tags.find(t => t.category === 'visual')?.text || '';
    const t = tags.find(t => t.category === 'tone')?.text || '';
    const p = tags.find(t => t.category === 'purpose')?.text || '';
    const f = tags.find(t => t.category === 'feature')?.text || '';
    const customTags = tags.filter(t => t.isCustom).map(t => t.text);
    
    let desc = `這是一份視覺上採用「${v}」風格的簡報，整體語氣「${t}」，非常適合用於「${p}」的場合，並且內容呈現上偏向「${f}」。`;
    if (customTags.length > 0) {
      desc += ` 同時具備以下自訂特點：「${customTags.join('」、「')}」。`;
    }
    return desc;
  };

  const rollSuggestions = () => {
    const shuffled = [...PROMPT_POOL].sort(() => 0.5 - Math.random());
    setSuggestions(shuffled.slice(0, 3));
  };

  const handleGenerateContextualSuggestions = async () => {
    if (!apiKey.trim()) {
      rollSuggestions();
      return;
    }
    setIsGeneratingSuggestions(true);
    try {
      const actualModel = baseUrl.includes('azure.com') ? selectedModel.replace(/^github\//, '') : selectedModel;
      const response = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: actualModel,
          messages: [
            { role: "system", content: "你是一個簡報助理。請根據目前的對話紀錄與簡報狀態，推測使用者下一步可能想問什麼或修改什麼。請提供 3 個簡短的建議指令（每個不超過 15 字）。請務必以 JSON 格式回傳：{ \"suggestions\": [\"建議1\", \"建議2\", \"建議3\"] }" },
            ...messages.map(m => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.content }))
          ],
          response_format: { type: "json_object" }
        })
      });

      if (response.ok) {
        const data = await response.json();
        const parsed = JSON.parse(data.choices[0].message.content);
        if (parsed.suggestions && Array.isArray(parsed.suggestions)) {
          setSuggestions(parsed.suggestions.slice(0, 3));
          return;
        }
      }
    } catch (error) {
      console.error("Failed to generate contextual suggestions:", error);
    } finally {
      setIsGeneratingSuggestions(false);
    }
    // Fallback if API fails
    rollSuggestions();
  };

  const handleGenerateOutline = async () => {
    if (!topic.trim()) return;
    if (!apiKey.trim()) {
      alert('請先在左側設定區輸入您的 API Key！');
      return;
    }

    setIsGenerating(true);
    
    try {
      const styleDesc = getStyleDescription(styleTags);
      const systemPrompt = `你是一個專業的簡報製作助理。請根據使用者的主題，生成一份包含 4-6 頁的簡報大綱與內容。
【簡報風格與情境設定】
${styleDesc}
(請務必讓簡報的標題、大綱與講者備忘錄都符合上述的語氣與情境)

請務必以 JSON 格式回傳，格式如下：
{
  "title": "簡報主標題",
  "slides": [
    {
      "title": "單頁標題",
      "bullets": ["重點1", "重點2", "重點3"],
      "notes": "講者備忘錄"
    }
  ]
}`;

      const actualModel = baseUrl.includes('azure.com') ? selectedModel.replace(/^github\//, '') : selectedModel;

      const response = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: actualModel,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `請幫我製作關於「${topic}」的簡報` }
          ],
          response_format: { type: "json_object" }
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API 錯誤 (${response.status}): ${errText}`);
      }

      const data = await response.json();
      const content = data.choices[0].message.content;
      const parsed = JSON.parse(content);

      setPresentationTitle(parsed.title || topic);
      setSlides(parsed.slides.map((s: any, i: number) => ({ id: i.toString(), ...s })));
      
      setMessages(prev => [...prev, { 
        id: Date.now().toString(), 
        role: 'ai', 
        content: `我已經為您生成了「${parsed.title || topic}」的簡報大綱！\n\n套用的風格：\n${styleDesc}\n\n您可以在右側預覽。如果有任何需要修改的地方，隨時告訴我！` 
      }]);
      setView('preview');

    } catch (error: any) {
      console.error(error);
      alert(error.message || '生成失敗，請檢查 API Key 或網路連線。');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyMarkdown = () => {
    if (slides.length === 0) return;
    const md = `# ${presentationTitle}\n\n` + slides.map((s, i) => 
      `## Slide ${i + 1}: ${s.title}\n${s.bullets.map(b => `- ${b}`).join('\n')}\n\n> 備忘錄：${s.notes}`
    ).join('\n\n---\n\n');
    
    navigator.clipboard.writeText(md).then(() => {
      alert('已複製 Markdown 到剪貼簿！');
    }).catch(err => {
      console.error('複製失敗', err);
      alert('複製失敗，請重試。');
    });
  };

  const handleEditClick = (slide: Slide) => {
    setEditingSlideId(slide.id);
    setEditForm({ ...slide, bullets: [...slide.bullets] });
  };

  const handleSaveEdit = () => {
    if (!editForm) return;
    setSlides(prev => prev.map(s => s.id === editForm.id ? editForm : s));
    setEditingSlideId(null);
    setEditForm(null);
  };

  const handleCancelEdit = () => {
    setEditingSlideId(null);
    setEditForm(null);
  };

  const handleBulletChange = (index: number, value: string) => {
    if (!editForm) return;
    const newBullets = [...editForm.bullets];
    newBullets[index] = value;
    setEditForm({ ...editForm, bullets: newBullets });
  };

  const handleAddBullet = () => {
    if (!editForm) return;
    setEditForm({ ...editForm, bullets: [...editForm.bullets, ''] });
  };

  const handleRemoveBullet = (index: number) => {
    if (!editForm) return;
    const newBullets = editForm.bullets.filter((_, i) => i !== index);
    setEditForm({ ...editForm, bullets: newBullets });
  };

  const toggleSlidePin = (id: string) => {
    setSlides(prev => prev.map(s => s.id === id ? { ...s, pinned: !s.pinned } : s));
  };

  const handleExportPPT = () => {
    if (slides.length === 0) return;
    
    const pres = new pptxgen();
    
    const titleSlide = pres.addSlide();
    titleSlide.addText(presentationTitle, { x: 1, y: 2, w: '80%', h: 1, fontSize: 44, bold: true, align: 'center', color: '363636' });
    
    slides.forEach(slide => {
      const s = pres.addSlide();
      s.addText(slide.title, { x: 0.5, y: 0.5, w: '90%', h: 1, fontSize: 32, bold: true, color: '003366' });
      
      const bulletItems = slide.bullets.map(b => ({ text: b, options: { bullet: true } }));
      s.addText(bulletItems, { x: 0.5, y: 1.8, w: '90%', h: 3, fontSize: 24, color: '363636', margin: 10 });
      
      if (slide.notes) {
        s.addNotes(slide.notes);
      }
    });

    pres.writeFile({ fileName: `${presentationTitle}.pptx` });
  };

  const handleSendMessage = async (e?: React.FormEvent, overrideMsg?: string) => {
    if (e) e.preventDefault();
    const msgToSend = overrideMsg || chatInput;
    if (!msgToSend.trim()) return;
    if (!apiKey.trim()) {
      alert('請先在左側設定區輸入您的 API Key！');
      return;
    }
    
    const newUserMsg: Message = { id: Date.now().toString(), role: 'user', content: msgToSend };
    const updatedMessages = [...messages, newUserMsg];
    setMessages(updatedMessages);
    setChatInput('');
    setIsChatting(true);
    
    // Static roll to refresh suggestions immediately, user can click AI button if they want contextual ones
    rollSuggestions();
    
    try {
      const contextPrompt = `目前的簡報標題：${presentationTitle}\n目前的投影片內容：\n${JSON.stringify(slides, null, 2)}\n\n請根據使用者的指示回答。如果使用者要求修改簡報內容（例如新增、刪除、修改投影片），請務必回傳完整的 JSON 格式（包含 title 與 slides 陣列），並用 \`\`\`json 和 \`\`\` 包裝起來，系統會自動讀取它來更新畫面。
⚠️ 重要指示：
1. 投影片資料中若有 \`"pinned": true\`，代表使用者已釘選該頁，請**絕對不要**修改該頁的任何內容（包含 id, title, bullets, notes 等），必須原封不動地保留在回傳的 JSON 中。
2. 你可以自由修改、刪除或新增「未釘選」的投影片。
如果只是普通對話或建議，請直接用文字回覆。`;
      
      const apiMessages = [
        { role: "system", content: `你是一個簡報助理。${contextPrompt}` },
        ...updatedMessages.map(m => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.content }))
      ];

      const actualModel = baseUrl.includes('azure.com') ? selectedModel.replace(/^github\//, '') : selectedModel;

      const response = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: actualModel,
          messages: apiMessages
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API 錯誤 (${response.status}): ${errText}`);
      }

      const data = await response.json();
      const content = data.choices[0].message.content;
      
      // Try to parse JSON if AI decided to update slides
      let parsedSlides = null;
      try {
        const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/) || content.match(/```([\s\S]*?)```/);
        const jsonStr = jsonMatch ? jsonMatch[1] : content;
        const parsed = JSON.parse(jsonStr);
        if (parsed.slides && Array.isArray(parsed.slides)) {
          parsedSlides = parsed;
        }
      } catch (e) {
        // Not a valid JSON update, treat as normal text
      }

      if (parsedSlides) {
        setSlides(parsedSlides.slides.map((s: any, i: number) => ({ id: i.toString(), ...s })));
        if (parsedSlides.title) setPresentationTitle(parsedSlides.title);
        
        // Remove the raw JSON from the chat message to keep it clean
        const cleanContent = content.replace(/```json\n[\s\S]*?\n```/, '').replace(/```[\s\S]*?```/, '').trim();
        
        setMessages(prev => [...prev, { 
          id: (Date.now() + 1).toString(), 
          role: 'ai', 
          content: cleanContent || '我已經為您更新了右側的簡報內容！請查看預覽。' 
        }]);
        setView('preview');
      } else {
        setMessages(prev => [...prev, { 
          id: (Date.now() + 1).toString(), 
          role: 'ai', 
          content: content 
        }]);
      }

    } catch (error: any) {
      console.error(error);
      setMessages(prev => [...prev, { id: Date.now().toString(), role: 'ai', content: `發生錯誤：${error.message}` }]);
    } finally {
      setIsChatting(false);
    }
  };

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans text-slate-900 overflow-hidden">
      
      {/* Left Sidebar: Settings & Chat */}
      <div className="w-80 bg-white border-r border-slate-200 flex flex-col shadow-sm z-10">
        
        {/* Settings Section */}
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-2 mb-4 text-slate-800 font-semibold">
            <Settings className="w-5 h-5 text-indigo-600" />
            <h2>設定 (Settings)</h2>
          </div>
          
          <div className="space-y-4">
            <div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-1.5 uppercase tracking-wider">
                <Key className="w-3.5 h-3.5" /> API Key
              </label>
              <input 
                type="password" 
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="輸入 GitHub Models API Key"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
              />
            </div>
            
            <div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-1.5 uppercase tracking-wider">
                <Box className="w-3.5 h-3.5" /> 模型 (Model)
              </label>
              <select 
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors appearance-none"
              >
                <option value="github/gpt-5-mini">github/gpt-5-mini (快速)</option>
                <option value="github/gpt-4.1">github/gpt-4.1 (高階推理)</option>
              </select>
            </div>

            <div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-1.5 uppercase tracking-wider">
                <Link className="w-3.5 h-3.5" /> API Endpoint
              </label>
              <input 
                type="text" 
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://models.inference.ai.azure.com/chat/completions"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
              />
            </div>
          </div>
        </div>

        {/* Chat Section */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-700">AI 簡報助理</h3>
            </div>
            <button
              onClick={handleCopyMarkdown}
              disabled={slides.length === 0}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-indigo-600 transition-colors disabled:opacity-50"
              title="將目前簡報複製為 Markdown"
            >
              <Copy className="w-3.5 h-3.5" />
              複製 Markdown
            </button>
          </div>
          
          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map(msg => (
              <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap ${
                  msg.role === 'user' 
                    ? 'bg-indigo-600 text-white rounded-tr-sm' 
                    : 'bg-slate-100 text-slate-800 rounded-tl-sm'
                }`}>
                  {msg.content}
                </div>
              </div>
            ))}
            {isChatting && (
              <div className="flex flex-col items-start">
                <div className="max-w-[85%] rounded-2xl px-4 py-2.5 text-sm bg-slate-100 text-slate-800 rounded-tl-sm flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                  <span className="text-slate-500">思考中...</span>
                </div>
              </div>
            )}
          </div>
          
          {/* Chat Input & Suggestions */}
          <div className="p-4 bg-white border-t border-slate-100 flex flex-col gap-3">
            {/* Quick Suggestions */}
            <div className="flex flex-wrap gap-2 items-center">
              <button 
                onClick={rollSuggestions}
                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-colors"
                title="隨機換一批建議"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={handleGenerateContextualSuggestions}
                disabled={isGeneratingSuggestions || !apiKey}
                className="flex items-center gap-1 px-2 py-1.5 text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-md text-[11px] font-medium transition-colors disabled:opacity-50"
                title={!apiKey ? "請先輸入 API Key" : "根據上下文產生智慧建議"}
              >
                {isGeneratingSuggestions ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                AI 建議
              </button>
              
              {suggestions.map((suggestion, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(undefined, suggestion)}
                  disabled={isChatting}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] rounded-full transition-colors disabled:opacity-50 text-left truncate max-w-[180px]"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => handleSendMessage(e)} className="relative">
              <input 
                type="text" 
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={isChatting}
                placeholder="跟 AI 討論簡報內容..."
                className="w-full pl-4 pr-10 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors disabled:opacity-50"
              />
              <button 
                type="submit"
                disabled={!chatInput.trim() || isChatting}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Right Main Workspace */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0">
          <div className="flex items-center gap-3 flex-1">
            {view === 'preview' && (
              <button
                onClick={() => setView('home')}
                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                title="返回編輯首頁"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <LayoutTemplate className="w-5 h-5 text-slate-400" />
            <input 
              type="text"
              value={presentationTitle}
              onChange={(e) => setPresentationTitle(e.target.value)}
              className="text-lg font-semibold text-slate-800 bg-transparent border-none focus:outline-none focus:ring-0 w-full max-w-md placeholder:text-slate-300"
              placeholder="未命名簡報"
            />
          </div>
          
          <button 
            onClick={handleExportPPT}
            disabled={slides.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            匯出 PPTX
          </button>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-8">
          <div className="max-w-5xl mx-auto">
            
            {view === 'home' ? (
              // Empty State: Topic Input & Style Config
              <div className="flex flex-col items-center justify-center min-h-[70vh] text-center">
                <div className="w-16 h-16 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center mb-6 shadow-sm">
                  <Sparkles className="w-8 h-8" />
                </div>
                <h1 className="text-3xl font-bold text-slate-900 mb-3">今天想做什麼簡報？</h1>
                <p className="text-slate-500 mb-8 max-w-md">
                  輸入一個主題，AI 將為你自動生成大綱、擴充內容，並排版成精美的投影片。
                </p>

                {/* Style Configuration Panel */}
                <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl p-5 mb-8 shadow-sm text-left">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                      <LayoutTemplate className="w-4 h-4 text-indigo-500" />
                      風格靈感 (Style Inspiration)
                    </h3>
                    <button 
                      onClick={rollStyle}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded-lg text-xs font-medium transition-colors"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      隨機擲骰
                    </button>
                  </div>
                  
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 mb-4">
                    <p className="text-slate-700 text-sm leading-relaxed">
                      {getStyleDescription(styleTags)}
                    </p>
                  </div>
                  
                  <div className="flex flex-wrap gap-2">
                    {styleTags.map(tag => (
                      <button
                        key={tag.category}
                        onClick={() => tag.isCustom ? removeCustomTag(tag.category) : togglePin(tag.category)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                          tag.pinned 
                            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200' 
                            : 'bg-white border border-slate-200 text-slate-600 hover:border-indigo-300 hover:bg-indigo-50'
                        }`}
                        title={tag.isCustom ? "移除此標籤" : "釘選/取消釘選"}
                      >
                        {tag.isCustom ? (
                          <X className="w-3 h-3 opacity-70 hover:opacity-100" />
                        ) : (
                          <Pin className={`w-3 h-3 ${tag.pinned ? 'fill-current' : ''}`} />
                        )}
                        {tag.text}
                      </button>
                    ))}
                  </div>
                  
                  {/* Custom Tag Input */}
                  <div className="mt-4 flex items-center gap-2">
                    <input
                      type="text"
                      value={customTagInput}
                      onChange={(e) => setCustomTagInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddCustomTag()}
                      placeholder="輸入自訂風格標籤 (例如：蘋果發表會風格) 並按 Enter..."
                      className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-colors"
                    />
                    <button
                      onClick={handleAddCustomTag}
                      disabled={!customTagInput.trim()}
                      className="px-3 py-2 bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg disabled:opacity-50 transition-colors flex items-center gap-1 text-sm font-medium"
                    >
                      <Plus className="w-4 h-4" />
                      新增
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-400 mt-3 flex items-center gap-1">
                    *點擊標籤可以將其「釘選」，下次擲骰子時該元素將會保留。自訂標籤點擊可移除。
                  </p>
                </div>
                
                {/* Topic Input */}
                <div className="w-full max-w-2xl relative flex items-start shadow-lg shadow-slate-200/50 rounded-2xl bg-white p-2 border border-slate-200">
                  <textarea 
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleGenerateOutline();
                      }
                    }}
                    placeholder="請輸入簡報主題，或貼上長篇草稿、與 AI 討論的內容... (Shift+Enter 換行)"
                    className="flex-1 px-4 py-3 text-base bg-transparent border-none focus:outline-none focus:ring-0 placeholder:text-slate-300 resize-none min-h-[120px]"
                  />
                  <button 
                    onClick={handleGenerateOutline}
                    disabled={!topic.trim() || isGenerating}
                    className="flex items-center gap-2 px-6 py-3 mt-2 mr-2 bg-indigo-600 text-white font-medium rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-all shrink-0"
                  >
                    {isGenerating ? (
                      <><Loader2 className="w-5 h-5 animate-spin" /> 生成中...</>
                    ) : (
                      <><Sparkles className="w-5 h-5" /> 生成大綱</>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              // Slides Grid
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-slate-800">投影片預覽</h2>
                  <div className="flex items-center gap-3">
                    <div className="flex gap-1.5">
                      {styleTags.map(tag => (
                        <span key={tag.category} className="text-[10px] text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                          {tag.text}
                        </span>
                      ))}
                    </div>
                    <span className="text-sm text-slate-500 font-medium bg-slate-100 px-3 py-1 rounded-full">
                      共 {slides.length} 頁
                    </span>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {slides.map((slide, index) => (
                    <div key={slide.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow group flex flex-col">
                      {editingSlideId === slide.id && editForm ? (
                        // EDIT MODE
                        <div className="flex flex-col h-full">
                          <div className="bg-slate-50 px-5 py-3 border-b border-slate-100 flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-400 tracking-wider">編輯 SLIDE {index + 1}</span>
                            <div className="flex gap-2">
                              <button onClick={handleCancelEdit} className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-md transition-colors">取消</button>
                              <button onClick={handleSaveEdit} className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md transition-colors">儲存</button>
                            </div>
                          </div>
                          <div className="p-6 flex-1 flex flex-col gap-4 overflow-y-auto">
                            <div>
                              <label className="block text-xs font-medium text-slate-500 mb-1">標題</label>
                              <input type="text" value={editForm.title} onChange={e => setEditForm({...editForm, title: e.target.value})} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
                            </div>
                            <div className="flex-1">
                              <label className="block text-xs font-medium text-slate-500 mb-1">重點項目</label>
                              <div className="space-y-2">
                                {editForm.bullets.map((b, i) => (
                                  <div key={i} className="flex gap-2">
                                    <input type="text" value={b} onChange={e => handleBulletChange(i, e.target.value)} className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
                                    <button onClick={() => handleRemoveBullet(i)} className="p-2 text-slate-400 hover:text-red-500 rounded-lg"><X className="w-4 h-4" /></button>
                                  </div>
                                ))}
                                <button onClick={handleAddBullet} className="text-xs text-indigo-600 font-medium flex items-center gap-1 hover:text-indigo-700"><Plus className="w-3 h-3" /> 新增項目</button>
                              </div>
                            </div>
                          </div>
                          <div className="px-5 py-3 bg-amber-50/50 border-t border-amber-100/50">
                            <label className="block text-xs font-medium text-amber-800 mb-1">講者備忘錄</label>
                            <textarea value={editForm.notes} onChange={e => setEditForm({...editForm, notes: e.target.value})} className="w-full px-3 py-2 border border-amber-200/50 bg-white rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 resize-none h-20" />
                          </div>
                        </div>
                      ) : (
                        // VIEW MODE
                        <>
                          {/* Slide Header */}
                          <div className="bg-slate-50 px-5 py-3 border-b border-slate-100 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-400 tracking-wider">SLIDE {index + 1}</span>
                              {slide.pinned && <Pin className="w-3 h-3 text-indigo-600 fill-current" />}
                            </div>
                            <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => toggleSlidePin(slide.id)} className={`p-1.5 rounded-md transition-colors ${slide.pinned ? 'text-indigo-600 bg-indigo-50' : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'}`} title={slide.pinned ? "取消釘選" : "釘選此頁 (AI 將不會修改它)"}>
                                <Pin className={`w-4 h-4 ${slide.pinned ? 'fill-current' : ''}`} />
                              </button>
                              <button onClick={() => handleEditClick(slide)} className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors" title="編輯此頁">
                                <Edit3 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                          
                          {/* Slide Content */}
                          <div className="p-6 aspect-[16/9] flex flex-col">
                            <h3 className="text-2xl font-bold text-slate-900 mb-6 leading-tight">{slide.title}</h3>
                            <ul className="space-y-3 flex-1">
                              {slide.bullets.map((bullet, i) => (
                                <li key={i} className="flex items-start gap-3 text-slate-700">
                                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-2 shrink-0" />
                                  <span className="text-lg leading-relaxed">{bullet}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          
                          {/* Speaker Notes */}
                          <div className="px-5 py-3 bg-amber-50/50 border-t border-amber-100/50">
                            <div className="flex items-start gap-2">
                              <FileText className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                              <div>
                                <span className="text-xs font-semibold text-amber-800 block mb-0.5">講者備忘錄</span>
                                <p className="text-sm text-amber-700/80 leading-relaxed">{slide.notes}</p>
                              </div>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                  
                  {/* Add Slide Button */}
                  <button className="border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center aspect-[16/9] text-slate-400 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50/50 transition-all">
                    <Plus className="w-8 h-8 mb-2" />
                    <span className="font-medium">新增投影片</span>
                  </button>
                </div>
              </div>
            )}
            
          </div>
        </main>
      </div>
    </div>
  );
}
