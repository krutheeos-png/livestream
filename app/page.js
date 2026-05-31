"use client";

import React, { useState, useEffect, useRef } from "react";
import Script from "next/script";

export default function LiveStudio() {
  const [courseId, setCourseId] = useState("physics_101");
  const [topic, setTopic] = useState("ห้องเรียนไลฟ์สดสตรีมมิ่ง");
  const [role, setRole] = useState("STUDENT"); // TEACHER or STUDENT
  const [displayName, setDisplayName] = useState("ผู้เรียน");
  const [activeTab, setActiveTab] = useState("whiteboard"); // whiteboard, chat, summary, simulator
  const [jitsiLoaded, setJitsiLoaded] = useState(false);
  const [isJitsiFloating, setIsJitsiFloating] = useState(false);
  const [speechEnabled, setSpeechEnabled] = useState(false);
  const [subtitles, setSubtitles] = useState("");
  
  // Chat States
  const [chatMessages, setChatMessages] = useState([
    { sender: "ระบบ", text: "ยินดีต้อนรับสู่ห้องเรียน LearnHere Live! ห้องเรียนสดมีระบบกระดานและ AI สรุปบทเรียนสด", isSystem: true }
  ]);
  const [chatInput, setChatInput] = useState("");
  const chatLogs = useRef([]);

  // Poll States
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOpt1, setPollOpt1] = useState("");
  const [pollOpt2, setPollOpt2] = useState("");
  const [activePoll, setActivePoll] = useState(null);

  // AI Summary States
  const [aiSummaryResult, setAiSummaryResult] = useState("");
  const [aiSummaryLoading, setAiSummaryLoading] = useState(false);

  // Whiteboard References & Canvas State
  const wbCanvasRef = useRef(null);
  const [wbColor, setWbColor] = useState("#000000");
  const [wbBrushSize, setWbBrushSize] = useState(6);
  const wbIsDrawing = useRef(false);
  const wbCtx = useRef(null);

  // Lab Simulator States
  const labCanvasRef = useRef(null);
  const [labType, setLabType] = useState("physics"); // physics or chemistry
  const [circuitSuccess, setCircuitSuccess] = useState(false);
  const [acidAdded, setAcidAdded] = useState(0);
  const [baseAdded, setBaseAdded] = useState(0);
  const [chemPh, setChemPh] = useState(7.0);
  const [chemColor, setChemColor] = useState("rgba(16, 185, 129, 0.7)");
  const [labStatusText, setLabStatusText] = useState("💡 คำแนะนำ: ลองคลิกเชื่อมต่อขั้วสายไฟ ลากต่อแบตเตอรี่กับหลอดไฟเพื่อให้วงจรทำงาน!");
  const labElements = useRef([]);
  const selectedLabElement = useRef(null);
  const labInterval = useRef(null);

  const jitsiAPI = useRef(null);
  const recognitionRef = useRef(null);

  // ----------------------------------------------------
  // Read parameters from URL query on client mount
  // ----------------------------------------------------
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlCourseId = params.get("courseId") || "physics_101";
      const urlTopic = params.get("topic") || "ห้องเรียนไลฟ์สดสตรีมมิ่ง";
      const urlRole = params.get("role") || "STUDENT";
      const urlDisplayName = params.get("displayName") || (urlRole === "TEACHER" ? "คุณครู (LearnHere Host)" : "ผู้เรียน");

      setCourseId(urlCourseId);
      setTopic(urlTopic);
      setRole(urlRole);
      setDisplayName(urlDisplayName);
    }
  }, []);

  // ----------------------------------------------------
  // Handle postMessage communication back from parent (GAS)
  // ----------------------------------------------------
  useEffect(() => {
    const handleMessageEvent = (event) => {
      if (event.data && event.data.type === "AI_SUMMARY_RESULT") {
        setAiSummaryLoading(false);
        if (event.data.success) {
          setAiSummaryResult(event.data.reply);
        } else {
          alert("พี่ MiN AI สรุปผลล้มเหลว: " + event.data.message);
        }
      }
    };
    window.addEventListener("message", handleMessageEvent);
    return () => window.removeEventListener("message", handleMessageEvent);
  }, []);

  // ----------------------------------------------------
  // Setup Jitsi Embed when script loads & parameters change
  // ----------------------------------------------------
  useEffect(() => {
    if (jitsiLoaded && !isJitsiFloating) {
      loadJitsiInline();
    }
    return () => {
      if (jitsiAPI.current) {
        jitsiAPI.current.dispose();
      }
    };
  }, [jitsiLoaded, isJitsiFloating, courseId, displayName, role]);

  const loadJitsiInline = () => {
    if (jitsiAPI.current) {
      jitsiAPI.current.dispose();
    }
    const domain = "meet.jit.si";
    const options = {
      roomName: "LearnHere_Live_Room_" + courseId,
      width: "100%",
      height: "100%",
      parentNode: document.getElementById("liveJitsiMeetFrame"),
      userInfo: {
        displayName: displayName,
      },
      configOverwrite: {
        startWithAudioMuted: role !== "TEACHER",
        startWithVideoMuted: role !== "TEACHER",
        lobby: {
          enabled: false,
        },
      },
      interfaceConfigOverwrite: {
        TILE_VIEW_MAX_COLUMNS: 3,
        TOOLBAR_BUTTONS: [
          "microphone", "camera", "closedcaptions", "desktop", "embedmeeting", "fullscreen",
          "fodeviceselection", "hangup", "profile", "chat", "recording",
          "livestreaming", "etherpad", "sharedvideo", "settings", "raisehand",
          "videoquality", "filmstrip", "feedback", "stats", "shortcuts",
          "tileview", "videobackgroundblur", "download", "help", "mute-everyone",
          "security"
        ],
      },
    };

    if (window.JitsiMeetExternalAPI) {
      jitsiAPI.current = new window.JitsiMeetExternalAPI(domain, options);
      
      // Explicitly allow capture inside iframe
      setTimeout(() => {
        const iframe = document.getElementById("liveJitsiMeetFrame")?.querySelector("iframe");
        if (iframe) {
          iframe.setAttribute("allow", "camera; microphone; display-capture; autoplay; clipboard-write;");
        }
      }, 1000);

      jitsiAPI.current.addEventListener("videoConferenceLeft", () => {
        triggerCloseStudio();
      });
    }
  };

  const launchFloatingVideoWidget = () => {
    if (jitsiAPI.current) {
      jitsiAPI.current.dispose();
      jitsiAPI.current = null;
    }
    setIsJitsiFloating(true);
    const roomName = "LearnHere_Live_Room_" + courseId;
    const url = `https://meet.jit.si/${roomName}#userInfo.displayName=${encodeURIComponent(displayName)}`;
    const windowFeatures = "width=380,height=480,menubar=no,toolbar=no,location=no,status=no,resizable=yes";
    
    const floatingWin = window.open(url, "LearnHereLiveVideo", windowFeatures);
    if (!floatingWin) {
      alert("หน้าต่างลอยถูกบล็อก! กรุณาอนุญาตให้แสดงป๊อปอัปเพื่อเปิดใช้งาน");
      setIsJitsiFloating(false);
    }
  };

  const pullVideoBackToFrame = () => {
    setIsJitsiFloating(false);
  };

  // ----------------------------------------------------
  // Interactive Whiteboard Logic
  // ----------------------------------------------------
  useEffect(() => {
    if (activeTab === "whiteboard" && wbCanvasRef.current) {
      const canvas = wbCanvasRef.current;
      const container = canvas.parentElement;
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
      wbCtx.current = canvas.getContext("2d");
      wbCtx.current.strokeStyle = wbColor;
      wbCtx.current.lineWidth = wbBrushSize;
      wbCtx.current.lineCap = "round";
      wbCtx.current.lineJoin = "round";
    }
  }, [activeTab, wbColor, wbBrushSize]);

  const handleWbStart = (x, y) => {
    wbIsDrawing.current = true;
    wbCtx.current.beginPath();
    wbCtx.current.moveTo(x, y);
  };

  const handleWbMove = (x, y) => {
    if (!wbIsDrawing.current) return;
    wbCtx.current.lineTo(x, y);
    wbCtx.current.stroke();
  };

  const handleWbEnd = () => {
    wbIsDrawing.current = false;
  };

  const clearWbCanvas = () => {
    if (wbCanvasRef.current && wbCtx.current) {
      wbCtx.current.clearRect(0, 0, wbCanvasRef.current.width, wbCanvasRef.current.height);
    }
  };

  // ----------------------------------------------------
  // Interactive Lab Simulator Logic
  // ----------------------------------------------------
  useEffect(() => {
    if (activeTab === "simulator" && labCanvasRef.current) {
      initLabSimulator();
    }
    return () => {
      if (labInterval.current) clearInterval(labInterval.current);
    };
  }, [activeTab, labType]);

  const initLabSimulator = () => {
    const canvas = labCanvasRef.current;
    canvas.width = canvas.parentElement.clientWidth;
    canvas.height = canvas.parentElement.clientHeight;
    
    resetLabSimulator();
    
    if (labInterval.current) clearInterval(labInterval.current);
    labInterval.current = setInterval(drawLabFrame, 1000 / 30);
  };

  const resetLabSimulator = () => {
    setCircuitSuccess(false);
    setAcidAdded(0);
    setBaseAdded(0);
    setChemPh(7.0);
    setChemColor("rgba(16, 185, 129, 0.7)");
    setLabStatusText(
      labType === "physics"
        ? "💡 คำแนะนำ: ลองคลิกเชื่อมต่อขั้วสายไฟ ลากต่อแบตเตอรี่กับหลอดไฟเพื่อให้วงจรทำงาน!"
        : "🧪 ผสมสารเคมี pH: 7.0 | ปฏิกิริยาสะเทินเชิงเคมี"
    );

    const canvas = labCanvasRef.current;
    if (!canvas) return;

    if (labType === "physics") {
      labElements.current = [
        { id: "battery", x: canvas.width * 0.25, y: canvas.height * 0.5, r: 40, color: "#EF4444", termX: canvas.width * 0.25 + 40, termY: canvas.height * 0.5 },
        { id: "bulb", x: canvas.width * 0.75, y: canvas.height * 0.5, r: 40, color: "#475569", termX: canvas.width * 0.75 - 40, termY: canvas.height * 0.5 },
        { id: "cable", x1: 0, y1: 0, x2: 0, y2: 0, connected: false }
      ];
    } else {
      labElements.current = [
        { id: "acid", x: canvas.width * 0.15, y: canvas.height * 0.15, w: 70, h: 50, color: "#EF4444", label: "🔴 กรด (Acid)" },
        { id: "base", x: canvas.width * 0.65, y: canvas.height * 0.15, w: 70, h: 50, color: "#3B82F6", label: "🔵 เบส (Base)" },
        { id: "main", x: canvas.width * 0.35, y: canvas.height * 0.5, w: 120, h: 100, label: "🧪 บีกเกอร์ผสม" }
      ];
    }
  };

  const handleLabStart = (x, y) => {
    if (labType === "physics") {
      labElements.current.forEach(el => {
        if (el.id !== "cable") {
          const dist = Math.hypot(x - el.termX, y - el.termY);
          if (dist < 15) {
            selectedLabElement.current = { el, isTerm: true };
            const cable = labElements.current.find(c => c.id === "cable");
            cable.x1 = el.termX;
            cable.y1 = el.termY;
            cable.x2 = x;
            cable.y2 = y;
          }
        }
      });
    } else {
      labElements.current.forEach(el => {
        if (el.id === "acid" && x > el.x && x < el.x + el.w && y > el.y && y < el.y + el.h) {
          pourChemical("acid");
        }
        if (el.id === "base" && x > el.x && x < el.x + el.w && y > el.y && y < el.y + el.h) {
          pourChemical("base");
        }
      });
    }
  };

  const handleLabMove = (x, y) => {
    if (selectedLabElement.current && selectedLabElement.current.isTerm && labType === "physics") {
      const cable = labElements.current.find(c => c.id === "cable");
      cable.x2 = x;
      cable.y2 = y;
      
      const other = labElements.current.find(el => el.id !== "cable" && el.id !== selectedLabElement.current.el.id);
      if (other) {
        const dist = Math.hypot(x - other.termX, y - other.termY);
        if (dist < 15) {
          cable.x2 = other.termX;
          cable.y2 = other.termY;
          cable.connected = true;
          setCircuitSuccess(true);
          setLabStatusText("💡 สำเร็จ! ต่อสายไฟครบวงจร หลอดไฟสว่างโร่เลย! (+10 Duck Coins)");
          (window.opener || window.parent).postMessage({ type: "AWARD_COINS", coins: 10, reason: "ต่อวงจรไฟฟ้ากระแสตรงสำเร็จ" }, "*");
          selectedLabElement.current = null;
        }
      }
    }
  };

  const pourChemical = (type) => {
    let nextAcid = acidAdded;
    let nextBase = baseAdded;
    if (type === "acid") {
      nextAcid += 10;
      setAcidAdded(nextAcid);
    } else {
      nextBase += 10;
      setBaseAdded(nextBase);
    }
    
    const total = nextAcid + nextBase;
    if (total > 0) {
      const balance = (nextBase - nextAcid) / total;
      const ph = 7.0 + balance * 7.0;
      setChemPh(ph);
      
      let nextColor = "rgba(16, 185, 129, 0.7)";
      if (ph < 5.0) {
        nextColor = "rgba(239, 68, 68, 0.7)"; // Acidic red
      } else if (ph > 9.0) {
        nextColor = "rgba(37, 99, 235, 0.7)"; // Basic blue
      }
      setChemColor(nextColor);
      setLabStatusText(`🧪 ผสมสารเคมี pH: ${ph.toFixed(1)} | ปฏิกิริยาสะเทินเชิงเคมี`);
      
      if (Math.abs(ph - 7.0) < 0.5 && nextAcid > 20 && nextBase > 20) {
        setLabStatusText(`🧪 สำเร็จ! ผสมกรดและเบสได้ค่า pH ${ph.toFixed(1)} (เกลือเป็นกลาง) (+10 Duck Coins)`);
        (window.opener || window.parent).postMessage({ type: "AWARD_COINS", coins: 10, reason: "ผสมปฏิกิริยาเคมีสะเทินเกลือกลางสำเร็จ" }, "*");
      }
    }
  };

  const drawLabFrame = () => {
    const canvas = labCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    if (labType === "physics") {
      const bat = labElements.current.find(e => e.id === "battery");
      if (bat) {
        ctx.beginPath();
        ctx.arc(bat.x, bat.y, bat.r, 0, Math.PI * 2);
        ctx.fillStyle = bat.color;
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 11px Prompt";
        ctx.fillText("BATTERY", bat.x - 26, bat.y + 4);
        
        ctx.beginPath();
        ctx.arc(bat.termX, bat.termY, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#F59E0B";
        ctx.fill();
      }
      
      const bulb = labElements.current.find(e => e.id === "bulb");
      if (bulb) {
        ctx.beginPath();
        ctx.arc(bulb.x, bulb.y, bulb.r, 0, Math.PI * 2);
        ctx.fillStyle = circuitSuccess ? "#F59E0B" : "#475569";
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 11px Prompt";
        ctx.fillText("BULB", bulb.x - 15, bulb.y + 4);
        
        if (circuitSuccess) {
          for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
            ctx.beginPath();
            ctx.moveTo(bulb.x + Math.cos(a) * 45, bulb.y + Math.sin(a) * 45);
            ctx.lineTo(bulb.x + Math.cos(a) * 60, bulb.y + Math.sin(a) * 60);
            ctx.strokeStyle = "#FBBF24";
            ctx.lineWidth = 3;
            ctx.stroke();
          }
        }
        
        ctx.beginPath();
        ctx.arc(bulb.termX, bulb.termY, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#F59E0B";
        ctx.fill();
      }
      
      const cable = labElements.current.find(e => e.id === "cable");
      if (cable && cable.x1 > 0) {
        ctx.beginPath();
        ctx.moveTo(cable.x1, cable.y1);
        ctx.lineTo(cable.x2, cable.y2);
        ctx.strokeStyle = circuitSuccess ? "#10B981" : "#64748B";
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    } else {
      const acid = labElements.current.find(e => e.id === "acid");
      if (acid) {
        ctx.fillStyle = acid.color;
        ctx.fillRect(acid.x, acid.y, acid.w, acid.h);
        ctx.strokeStyle = "#FFFFFF";
        ctx.strokeRect(acid.x, acid.y, acid.w, acid.h);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "11px Prompt";
        ctx.fillText(acid.label, acid.x + 5, acid.y - 8);
      }
      
      const base = labElements.current.find(e => e.id === "base");
      if (base) {
        ctx.fillStyle = base.color;
        ctx.fillRect(base.x, base.y, base.w, base.h);
        ctx.strokeStyle = "#FFFFFF";
        ctx.strokeRect(base.x, base.y, base.w, base.h);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "11px Prompt";
        ctx.fillText(base.label, base.x + 5, base.y - 8);
      }
      
      const main = labElements.current.find(e => e.id === "main");
      if (main) {
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 3;
        ctx.strokeRect(main.x, main.y, main.w, main.h);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "11px Prompt";
        ctx.fillText(main.label, main.x + 10, main.y - 8);
        
        const liquidLevel = Math.min(acidAdded + baseAdded, main.h - 10);
        if (liquidLevel > 0) {
          ctx.fillStyle = chemColor;
          ctx.fillRect(main.x + 2, main.y + main.h - liquidLevel, main.w - 4, liquidLevel - 2);
          
          if (acidAdded > 10 && baseAdded > 10) {
            for (let i = 0; i < 6; i++) {
              const bx = main.x + 10 + Math.random() * (main.w - 20);
              const by = main.y + main.h - Math.random() * liquidLevel;
              ctx.beginPath();
              ctx.arc(bx, by, 3 + Math.random() * 2, 0, Math.PI * 2);
              ctx.fillStyle = "rgba(255,255,255,0.4)";
              ctx.fill();
            }
          }
        }
      }
    }
  };

  // ----------------------------------------------------
  // Chat & Poll Handlers
  // ----------------------------------------------------
  const sendChatMessage = () => {
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    const sender = role === "TEACHER" ? "คุณครู" : "ผู้เรียน";
    
    const newMsg = { sender, text };
    setChatMessages((prev) => [...prev, newMsg]);
    chatLogs.current.push(`${sender}: ${text}`);
    setChatInput("");

    if (role === "TEACHER" && (text.includes("?") || text.includes("ไหม") || text.includes("คะ") || text.includes("ครับ"))) {
      setTimeout(() => {
        setChatMessages((prev) => [...prev, { sender: "น้องเป็ด (ผู้เรียน)", text: "เข้าใจแจ่มแจ้งเลยครับคุณครู! AI สรุปใบงานสุดยอดมากครับ" }]);
        chatLogs.current.push("น้องเป็ด: เข้าใจแจ่มแจ้งเลยครับคุณครู! AI สรุปใบงานสุดยอดมากครับ");
      }, 3000);
    }
  };

  const launchQuickPoll = () => {
    if (!pollQuestion.trim()) return;
    const q = pollQuestion.trim();
    const o1 = pollOpt1.trim() || "เข้าใจ";
    const o2 = pollOpt2.trim() || "งงครับ";

    const poll = {
      question: q,
      options: [o1, o2],
      votes: [0, 0]
    };
    setActivePoll(poll);
    setPollQuestion("");

    // Simulate student votes
    let counter = 0;
    const intv = setInterval(() => {
      if (counter >= 8) {
        clearInterval(intv);
        return;
      }
      setActivePoll((prev) => {
        if (!prev) return null;
        const votes = [...prev.votes];
        const idx = Math.random() > 0.3 ? 0 : 1;
        votes[idx]++;
        return { ...prev, votes };
      });
      counter++;
    }, 1500);
  };

  // ----------------------------------------------------
  // Speech Transcription
  // ----------------------------------------------------
  const toggleSpeech = (checked) => {
    setSpeechEnabled(checked);
    if (!checked) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
      setSubtitles("");
      return;
    }

    const SpeechReq = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechReq) {
      alert("เบราว์เซอร์นี้ไม่รองรับระบบซับไตเติลสด!");
      setSpeechEnabled(false);
      return;
    }

    const rec = new SpeechReq();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "th-TH";
    rec.onstart = () => {
      setSubtitles("🎙️ เริ่มจับคำพูดสด...");
    };
    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        interim += event.results[i][0].transcript;
      }
      setSubtitles(interim || "🎙️ กำลังบันทึกเสียง...");
    };
    recognitionRef.current = rec;
    rec.start();
  };

  // ----------------------------------------------------
  // AI Summarization PostMessage Bridge
  // ----------------------------------------------------
  const requestAiSummary = () => {
    setAiSummaryLoading(true);
    const prompt = `ทำหน้าที่เป็นสรุปและถอดบทเรียนการสอนจากห้องเรียนไลฟ์สดสตรีมมิ่งในหัวข้อ: "${topic}"
    รายละเอียดบทสนทนาและบันทึกวิทยากร: 
    ${chatLogs.current.join("\n") || "คุณครูเริ่มไลฟ์สดสอนปูเนื้อหาสาระสำคัญและอธิบายโจทย์ตัวอย่างโดยละเอียด"}
    
    กรุณาเขียนโน้ตสรุปบทเรียนและเกร็ดความรู้ (Class Summary Sheet) ที่มีความเป็นมืออาชีพ สวยงาม และน่าอ่านเป็นข้อๆ ในรูปแบบ Markdown ภาษาไทย`;
    
    // Post to parent GAS
    (window.opener || window.parent).postMessage({
      type: "CALL_AI_SUMMARY",
      prompt: prompt
    }, "*");
  };

  // ----------------------------------------------------
  // Main control commands to post to parent
  // ----------------------------------------------------
  const triggerCloseStudio = () => {
    (window.opener || window.parent).postMessage({ type: "CLOSE_STUDIO" }, "*");
  };

  const triggerStopLive = () => {
    if (confirm("ต้องการสิ้นสุดห้องเรียนไลฟ์สดหรือไม่?")) {
      (window.opener || window.parent).postMessage({ type: "STOP_LIVESTREAM" }, "*");
    }
  };

  return (
    <div className="flex flex-col flex-1 h-screen w-screen overflow-hidden p-6 gap-6 bg-[#F1F5F9] select-none">
      <Script src="https://meet.jit.si/external_api.js" onLoad={() => setJitsiLoaded(true)} />
      
      {/* Header Panel */}
      <div className="flex justify-between items-center p-4 bg-white border border-[#E2E8F0] rounded-2xl flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse"></div>
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            🎥 Live Studio: {topic}
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <button className="save-key-btn" onClick={triggerCloseStudio}>
            🚪 ปิดหน้าต่างนี้
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-6 overflow-hidden">
        {/* Stream Frame */}
        <div className="flex flex-col gap-4 h-full min-h-0">
          <div className="live-video-container flex-1">
            <div className="live-studio-badge">🔴 LIVE</div>
            
            {isJitsiFloating ? (
              <div className="flex flex-col justify-center items-center h-full bg-[#F8FAFC] text-center border-2 border-dashed border-[#CBD5E1] rounded-2xl p-6">
                <span className="text-5xl mb-3">🟢</span>
                <h3 className="font-extrabold text-lg text-emerald-500 mb-2">หน้าต่างสตรีมลอยทำงานอยู่</h3>
                <p className="text-xs text-gray-500 max-w-xs leading-relaxed mb-4">
                  หน้าต่างวิดีโอ & เสียงแยกได้ลอยขึ้นมาให้ท่านใช้งานอย่างไม่จำกัดเรียบร้อยแล้ว!
                </p>
                <div className="flex gap-3 justify-center">
                  <button className="save-key-btn" onClick={pullVideoBackToFrame}>
                    📺 ดึงกลับมาหน้าจอหลัก
                  </button>
                  <button className="tool-btn bg-gray-100 hover:bg-gray-200" onClick={launchFloatingVideoWidget}>
                    🔄 เปิดหน้าต่างลอยซ้ำ
                  </button>
                </div>
              </div>
            ) : (
              <div id="liveJitsiMeetFrame" className="w-full h-full bg-[#1E293B]" />
            )}
            
            {speechEnabled && subtitles && (
              <div className="live-subtitles-bubble block">{subtitles}</div>
            )}
          </div>

          {/* Controllers */}
          <div className="flex justify-between items-center p-4 bg-white border border-[#E2E8F0] rounded-2xl flex-shrink-0 flex-wrap gap-3">
            <div>
              <h4 className="font-bold text-gray-800">{role === "TEACHER" ? "🔴 กำลังสตรีมการสอนสด" : "🟢 เข้าร่วมเรียนรู้สด"}</h4>
              <p className="text-xs text-gray-400">ห้องเรียนอบรมแบบถ่ายทอดสด WebRTC</p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <label className="flex items-center gap-2 text-xs font-bold text-red-500 bg-red-50 border border-red-200 px-3 py-2 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={speechEnabled}
                  onChange={(e) => toggleSpeech(e.target.checked)}
                  className="w-4 h-4 cursor-pointer"
                />
                <span>🎙️ เปิดซับ AI สด</span>
              </label>
              <button className="save-key-btn bg-indigo-600" onClick={launchFloatingVideoWidget}>
                🌐 เปิดกล้องเต็มจอแยก (แนะนำ 100%)
              </button>
              {role === "TEACHER" && (
                <button className="save-key-btn bg-red-500" onClick={triggerStopLive}>
                  🛑 สิ้นสุดการสอนสด
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar Workspace */}
        <div className="live-studio-sidebar h-full min-h-0 flex flex-col">
          <div className="live-tab-bar flex-shrink-0">
            <button className={`live-tab-btn ${activeTab === "whiteboard" ? "active" : ""}`} onClick={() => setActiveTab("whiteboard")}>
              🎨 ไวท์บอร์ด
            </button>
            <button className={`live-tab-btn ${activeTab === "chat" ? "active" : ""}`} onClick={() => setActiveTab("chat")}>
              💬 สนทนา & โพล
            </button>
            <button className={`live-tab-btn ${activeTab === "summary" ? "active" : ""}`} onClick={() => setActiveTab("summary")}>
              🤖 AI สรุป
            </button>
            <button className={`live-tab-btn ${activeTab === "simulator" ? "active" : ""}`} onClick={() => setActiveTab("simulator")}>
              🧪 แล็บจำลอง
            </button>
          </div>

          {/* Whiteboard */}
          <div className={`live-tab-content ${activeTab === "whiteboard" ? "active" : ""}`}>
            <div className="wb-controls flex-shrink-0">
              {["#000000", "#EF4444", "#3B82F6", "#10B981", "#F59E0B"].map((c) => (
                <button
                  key={c}
                  className={`wb-color-btn ${wbColor === c ? "active" : ""}`}
                  style={{ background: c }}
                  onClick={() => setWbColor(c)}
                />
              ))}
              <select
                className="tool-input py-1 px-2 border rounded-lg text-xs font-bold text-gray-700 ml-2"
                value={wbBrushSize}
                onChange={(e) => setWbBrushSize(parseInt(e.target.value))}
              >
                <option value="3">เส้นบาง (3px)</option>
                <option value="6">เส้นกลาง (6px)</option>
                <option value="12">เส้นหนา (12px)</option>
                <option value="24">ไฮไลต์ (24px)</option>
              </select>
              <button className="save-key-btn py-1 px-3 bg-rose-600 ml-auto border-none shadow-none text-xs" onClick={clearWbCanvas}>
                🧹 ล้างบอร์ด
              </button>
            </div>
            <div className="wb-canvas-container flex-1 min-h-[250px]">
              <canvas
                ref={wbCanvasRef}
                className="wb-canvas"
                onMouseDown={(e) => handleWbStart(e.nativeEvent.offsetX, e.nativeEvent.offsetY)}
                onMouseMove={(e) => handleWbMove(e.nativeEvent.offsetX, e.nativeEvent.offsetY)}
                onMouseUp={handleWbEnd}
                onMouseLeave={handleWbEnd}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  const rect = wbCanvasRef.current.getBoundingClientRect();
                  handleWbStart(t.clientX - rect.left, t.clientY - rect.top);
                }}
                onTouchMove={(e) => {
                  const t = e.touches[0];
                  const rect = wbCanvasRef.current.getBoundingClientRect();
                  handleWbMove(t.clientX - rect.left, t.clientY - rect.top);
                }}
                onTouchEnd={handleWbEnd}
              />
            </div>
          </div>

          {/* Chat & Polls */}
          <div className={`live-tab-content ${activeTab === "chat" ? "active" : ""}`}>
            {role === "TEACHER" && (
              <div className="mb-4 flex-shrink-0">
                <h4 className="font-extrabold text-indigo-600 text-xs mb-2">📊 จัดทำแบบสำรวจด่วน (Quick Poll)</h4>
                <div className="poll-builder-card p-3 flex flex-col gap-2">
                  <input
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    className="tool-input w-full text-xs"
                    placeholder="คำถามด่วนของคุณครู..."
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pollOpt1}
                      onChange={(e) => setPollOpt1(e.target.value)}
                      className="tool-input flex-1 text-xs"
                      placeholder="A (เข้าใจ)"
                    />
                    <input
                      type="text"
                      value={pollOpt2}
                      onChange={(e) => setPollOpt2(e.target.value)}
                      className="tool-input flex-1 text-xs"
                      placeholder="B (งงครับ)"
                    />
                  </div>
                  <button className="save-key-btn bg-indigo-600 w-full text-xs shadow-none border-none py-2" onClick={launchQuickPoll}>
                    🚀 โยนโพลขึ้นจอผู้เรียน
                  </button>
                </div>
              </div>
            )}

            {activePoll && (
              <div className="bg-white border border-[#E2E8F0] p-4 rounded-2xl mb-4 flex-shrink-0">
                <h4 className="font-bold text-gray-800 text-xs mb-2">โพลสด: {activePoll.question}</h4>
                <div className="flex flex-col gap-2">
                  {activePoll.options.map((opt, idx) => {
                    const totalVotes = activePoll.votes[0] + activePoll.votes[1] || 1;
                    const percentage = Math.round((activePoll.votes[idx] * 100) / totalVotes);
                    return (
                      <div key={idx}>
                        <span className="text-[10px] font-bold text-gray-500 block mb-1">{opt} ({activePoll.votes[idx]} คน)</span>
                        <div className="live-poll-result-bar-container">
                          <div className="live-poll-result-bar" style={{ width: `${percentage}%` }}></div>
                          <div className="live-poll-result-label">{opt}</div>
                          <div className="live-poll-result-percentage">{percentage}%</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button className="text-red-500 text-[10px] font-bold mt-2 ml-auto block" onClick={() => setActivePoll(null)}>
                  ❌ ปิดโพลนี้
                </button>
              </div>
            )}

            <div className="flex-1 flex flex-col min-h-[200px] border border-[#E2E8F0] bg-white rounded-2xl overflow-hidden">
              <div className="flex-1 p-4 overflow-y-auto flex flex-col gap-3 max-h-[300px]">
                {chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-2xl max-w-[85%] text-xs ${
                      msg.isSystem
                        ? "bg-gray-100 text-gray-500 self-center text-center w-full"
                        : msg.sender.includes("คุณ")
                        ? "bg-indigo-600 text-white self-end rounded-br-none"
                        : "bg-gray-100 text-gray-800 self-start rounded-bl-none"
                    }`}
                  >
                    {!msg.isSystem && <strong className="block text-[10px] opacity-75 mb-1">{msg.sender}</strong>}
                    {msg.text}
                  </div>
                ))}
              </div>
              <div className="flex p-3 bg-gray-50 border-t border-[#E2E8F0] gap-2 flex-shrink-0">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendChatMessage()}
                  className="tool-input flex-1 text-xs"
                  placeholder="พิมพ์ข้อความคุยห้องเรียนสด..."
                />
                <button className="save-key-btn bg-indigo-600 text-xs py-2 px-4 shadow-none border-none" onClick={sendChatMessage}>
                  🚀
                </button>
              </div>
            </div>
          </div>

          {/* AI Summary */}
          <div className={`live-tab-content ${activeTab === "summary" ? "active" : ""}`}>
            <div className="text-center p-4 bg-indigo-50 border border-dashed border-indigo-200 rounded-2xl mb-4 flex-shrink-0">
              <span className="text-4xl mb-2 block">🤖</span>
              <p className="text-xs text-gray-500 mb-3">กดปุ่มเพื่อให้ พี่ MiN AI ช่วยถอดสรุปเนื้อหาบทเรียนสด!</p>
              <button
                className="save-key-btn text-xs bg-emerald-600 border-none shadow-none"
                onClick={requestAiSummary}
                disabled={aiSummaryLoading}
              >
                {aiSummaryLoading ? "⏳ กำลังถอดข้อมูล..." : "🪄 เริ่มถอดบทเรียนด้วย AI"}
              </button>
            </div>
            
            {aiSummaryResult && (
              <div className="bg-white border border-[#E2E8F0] p-4 rounded-2xl flex-1 max-h-[300px] overflow-y-auto">
                <h4 className="font-bold text-gray-800 text-sm mb-3">⚡ สรุปสมุดโน้ตอัจฉริยะ</h4>
                <div className="text-xs text-gray-600 leading-relaxed whitespace-pre-wrap">
                  {aiSummaryResult}
                </div>
              </div>
            )}
          </div>

          {/* Lab Simulator */}
          <div className={`live-tab-content ${activeTab === "simulator" ? "active" : ""}`}>
            <div className="lab-controls-panel flex-shrink-0">
              <select
                className="lab-select text-xs font-bold"
                value={labType}
                onChange={(e) => setLabType(e.target.value)}
              >
                <option value="physics">🔋 แล็บไฟฟ้าพื้นฐาน</option>
                <option value="chemistry">🧪 แล็บเคมีผสมสาร</option>
              </select>
              <button className="save-key-btn py-1 px-3 bg-gray-500 border-none shadow-none text-xs ml-auto" onClick={resetLabSimulator}>
                🔄 รีเซ็ตแล็บ
              </button>
            </div>
            <div className="lab-canvas-container flex-1 min-h-[250px]">
              <canvas
                ref={labCanvasRef}
                className="lab-canvas"
                onMouseDown={(e) => handleLabStart(e.nativeEvent.offsetX, e.nativeEvent.offsetY)}
                onMouseMove={(e) => handleLabMove(e.nativeEvent.offsetX, e.nativeEvent.offsetY)}
                onMouseUp={() => { selectedLabElement.current = null; }}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  const rect = labCanvasRef.current.getBoundingClientRect();
                  handleLabStart(t.clientX - rect.left, t.clientY - rect.top);
                }}
                onTouchMove={(e) => {
                  const t = e.touches[0];
                  const rect = labCanvasRef.current.getBoundingClientRect();
                  handleLabMove(t.clientX - rect.left, t.clientY - rect.top);
                  e.preventDefault();
                }}
                onTouchEnd={() => { selectedLabElement.current = null; }}
              />
            </div>
            <div className="bg-[#1E293B] border border-[#334155] rounded-xl p-3 text-cyan-400 text-xs font-bold mt-3 flex-shrink-0">
              {labStatusText}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
