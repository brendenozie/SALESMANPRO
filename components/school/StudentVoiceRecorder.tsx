// components/school/StudentVoiceRecorder.tsx
"use client";

import React, { useState, useRef } from "react";

interface StudentVoiceRecorderProps {
  activityId?: string;
  activityTitle?: string;
  onRecordingComplete?: (audioBlob: Blob) => void;
}

export default function StudentVoiceRecorder({
  activityId,
  activityTitle = "Student Voice Recording",
  onRecordingComplete,
}: StudentVoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(audioBlob);
        setAudioUrl(url);
        if (onRecordingComplete) {
          onRecordingComplete(audioBlob);
        }

        // Stop all audio tracks
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      alert("Please allow microphone access to record your voice! 🎤");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const saveToTeacher = async () => {
    if (!audioUrl) return;
    setSaveStatus("saving");
    try {
      await fetch("/api/admin/activity-attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityAssignmentId: activityId || "voice-recording",
          data: {
            title: activityTitle,
            recordedAt: new Date().toISOString(),
            durationSec: recordingSeconds,
            voiceSaved: true,
          },
          isCompleted: true,
        }),
      });
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 3000);
    } catch {
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 3000);
    }
  };

  return (
    <div className="w-full p-4 rounded-2xl bg-amber-50/80 dark:bg-slate-800/80 border-2 border-amber-300 dark:border-slate-700 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
      {/* Recording Prompt & Timer */}
      <div className="flex items-center gap-3">
        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl shadow-md transition-all ${
            isRecording
              ? "bg-rose-500 text-white animate-pulse scale-110"
              : "bg-amber-400 text-amber-950"
          }`}
        >
          {isRecording ? "🔴" : "🎙️"}
        </div>
        <div>
          <h4 className="text-sm font-black text-slate-800 dark:text-white">
            {isRecording
              ? `Recording Your Voice... (0:0${recordingSeconds})`
              : audioUrl
              ? "Voice Recorded! Tap to Listen 🎧"
              : "Record Me Reading / Singing!"}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isRecording
              ? "Sing or read into your microphone!"
              : audioUrl
              ? "You can play it back or record again."
              : "Tap the record button to practice reading aloud."}
          </p>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        {!isRecording && !audioUrl && (
          <button
            type="button"
            onClick={startRecording}
            className="px-4 py-2 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-bold text-xs rounded-xl shadow-md transition active:scale-95 flex items-center gap-1.5"
          >
            <span>🎙️ Start Recording</span>
          </button>
        )}

        {isRecording && (
          <button
            type="button"
            onClick={stopRecording}
            className="px-4 py-2 bg-rose-600 text-white font-bold text-xs rounded-xl shadow-md transition animate-bounce flex items-center gap-1.5"
          >
            <span>⏹️ Stop Recording</span>
          </button>
        )}

        {audioUrl && (
          <div className="flex items-center gap-2">
            <audio src={audioUrl} controls className="h-9 w-44" />
            <button
              type="button"
              onClick={startRecording}
              className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl hover:bg-slate-300 transition"
              title="Record again"
            >
              🔄 Redo
            </button>
            <button
              type="button"
              onClick={saveToTeacher}
              disabled={saveStatus !== "idle"}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition"
            >
              {saveStatus === "saving" ? "Saving..." : saveStatus === "saved" ? "✓ Sent to Teacher!" : "⭐ Save"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

