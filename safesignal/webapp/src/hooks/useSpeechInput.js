/* Speech-to-text for the grounding sequence, via the Web Speech API.
 *
 * PRIVACY — read before extending this. In Chrome and Edge,
 * `webkitSpeechRecognition` is NOT on-device: the microphone audio is sent to
 * the browser vendor's servers for transcription. That means a user's spoken
 * words during a crisis leave their phone and reach a third party we don't
 * control. Consequences:
 *   * Speech is strictly OPTIONAL. Typing is always available and always
 *     equal — never make the mic the only way forward.
 *   * Grounding answers are never sent to the Selfty server and never
 *     stored. They live in component state and die with the overlay.
 *   * This is worth surfacing to the user in plain language before they press
 *     the mic (see GroundingSequence.jsx).
 *
 * AVAILABILITY — the API doesn't exist in Firefox, and in Chrome it needs
 * network access, so it will NOT work in the offline case the overlay is
 * explicitly built for. Typing is the fallback that always works. Callers must
 * treat `supported` as routine, not exceptional.
 */

import { useCallback, useEffect, useRef, useState } from "react";

const SpeechRecognitionCtor =
  typeof window !== "undefined" &&
  (window.SpeechRecognition || window.webkitSpeechRecognition);

export function useSpeechInput({ onTranscript, lang }) {
  const supported = Boolean(SpeechRecognitionCtor);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState(null);

  const recognitionRef = useRef(null);
  // Keep the latest callback without restarting recognition.
  const onTranscriptRef = useRef(onTranscript);
  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        /* already stopped */
      }
      recognitionRef.current = null;
    }
    setListening(false);
  }, []);

  const start = useCallback(() => {
    if (!supported || listening) return;
    setError(null);

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = lang || navigator.language || "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      if (transcript) onTranscriptRef.current(transcript);
    };
    recognition.onerror = (event) => {
      // "no-speech" and "aborted" are ordinary — the user said nothing, or
      // tapped stop. They are not failures worth alarming anyone about.
      setError(event.error);
      setListening(false);
    };
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
    }
  }, [supported, listening, lang]);

  // Never leave the mic open when the overlay goes away.
  useEffect(
    () => () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          /* nothing to abort */
        }
      }
    },
    []
  );

  return { supported, listening, error, start, stop };
}
