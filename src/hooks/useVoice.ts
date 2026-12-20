import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceSettings } from '../types.ts';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function stripMarkdownForSpeech(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, ' code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function useVoiceAssistant(voiceSettings: VoiceSettings) {
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const sttSupported = Boolean(getSpeechRecognitionCtor());
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!ttsSupported) return;
    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      setAvailableVoices(voices);
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [ttsSupported]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    async (onTranscript: (text: string, isFinal: boolean) => void) => {
      setVoiceError(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError(
          'Voice input is not supported in this browser. Try Chrome, Edge, or Safari with microphone access enabled.'
        );
        return;
      }

      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach((track) => track.stop());
        } catch {
          setVoiceError('Microphone permission was denied. Please allow microphone access to use voice input.');
          return;
        }
      }

      stopListening();
      try {
        const recognition = new Ctor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = voiceSettings.recognitionLang || 'en-US';

        recognition.onresult = (event) => {
          let finalChunk = '';
          let interimChunk = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const txt = res[0]?.transcript || '';
            if (res.isFinal) {
              finalChunk += txt;
            } else {
              interimChunk += txt;
            }
          }
          if (finalChunk) onTranscript(finalChunk, true);
          else if (interimChunk) onTranscript(interimChunk, false);
        };

        recognition.onerror = (event) => {
          if (event.error === 'not-allowed') {
            setVoiceError('Microphone access was blocked by the browser.');
          } else if (event.error === 'no-speech') {
            setVoiceError('No speech detected. Try speaking closer to your microphone.');
          } else if (event.error !== 'aborted') {
            setVoiceError(`Voice recognition stopped: ${event.error}.`);
          }
          setIsListening(false);
          recognitionRef.current = null;
        };

        recognition.onend = () => {
          setIsListening(false);
          recognitionRef.current = null;
        };

        recognitionRef.current = recognition;
        recognition.start();
        setIsListening(true);
      } catch {
        setVoiceError('Unable to start speech recognition.');
        setIsListening(false);
      }
    },
    [stopListening, voiceSettings.recognitionLang]
  );

  const stopSpeaking = useCallback(() => {
    if (ttsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setSpeakingMessageId(null);
  }, [ttsSupported]);

  const speakText = useCallback(
    (messageId: string, rawText: string) => {
      if (!ttsSupported) {
        setVoiceError('Text-to-speech is not supported in this browser.');
        return;
      }
      if (speakingMessageId === messageId) {
        stopSpeaking();
        return;
      }
      setVoiceError(null);
      window.speechSynthesis.cancel();
      const clean = stripMarkdownForSpeech(rawText);
      if (!clean) return;
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.rate = voiceSettings.rate || 1.0;
      utterance.pitch = voiceSettings.pitch || 1.0;
      if (voiceSettings.voiceURI) {
        const chosen = availableVoices.find((v) => v.voiceURI === voiceSettings.voiceURI);
        if (chosen) utterance.voice = chosen;
      }
      utterance.onend = () => setSpeakingMessageId(null);
      utterance.onerror = () => setSpeakingMessageId(null);
      setSpeakingMessageId(messageId);
      window.speechSynthesis.speak(utterance);
    },
    [availableVoices, speakingMessageId, stopSpeaking, ttsSupported, voiceSettings]
  );

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  return {
    sttSupported,
    ttsSupported,
    isListening,
    voiceError,
    setVoiceError,
    speakingMessageId,
    availableVoices,
    startListening,
    stopListening,
    speakText,
    stopSpeaking,
  };
}
