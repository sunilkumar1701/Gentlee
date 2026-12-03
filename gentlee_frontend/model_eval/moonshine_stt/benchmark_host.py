"""Host-only Moonshine 0.1.6 Small Streaming benchmark; no microphone or phone use."""
import argparse
import ctypes
import json
import os
import platform
import sys
import time
import wave
from pathlib import Path

import numpy as np
from moonshine_voice import ModelArch, Transcriber
from moonshine_voice.transcriber import LineTextChanged, LineCompleted


REFERENCES = {
    "short": "Open the notes app.",
    "long": "Please remind me to call Arun tomorrow morning, and add the meeting notes to my draft message.",
    "slow": "Search for the nearest railway station.",
    "silence": "",
    "noisy": "Open the notes app.",
}


def peak_working_set():
    class Counters(ctypes.Structure):
        _fields_ = [("cb", ctypes.c_ulong), ("PageFaultCount", ctypes.c_ulong),
                    ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                    ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                    ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t)]
    counters = Counters()
    counters.cb = ctypes.sizeof(counters)
    ctypes.windll.kernel32.GetCurrentProcess.restype = ctypes.c_void_p
    ctypes.windll.psapi.GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_ulong]
    handle = ctypes.windll.kernel32.GetCurrentProcess()
    if not ctypes.windll.psapi.GetProcessMemoryInfo(handle, ctypes.byref(counters), counters.cb):
        return None
    return counters.PeakWorkingSetSize


def read_wav(path):
    with wave.open(str(path), "rb") as wav:
        assert wav.getnchannels() == 1 and wav.getsampwidth() == 2
        rate = wav.getframerate()
        data = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(np.float32) / 32768
    return data, rate


def distance(a, b):
    a, b = list(a), list(b)
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        next_row = [i]
        for j, y in enumerate(b, 1):
            next_row.append(min(row[j] + 1, next_row[-1] + 1, row[j - 1] + (x != y)))
        row = next_row
    return row[-1]


def normalize(text):
    return " ".join("".join(c.lower() if c.isalnum() else " " for c in text).split())


def run_trial(model, audio, rate):
    lines = {}
    first_partial = None
    started = time.perf_counter()

    def listener(event):
        nonlocal first_partial
        if isinstance(event, (LineTextChanged, LineCompleted)):
            lines[event.line.line_id] = event.line.text
            if first_partial is None and isinstance(event, LineTextChanged) and event.line.text.strip():
                first_partial = time.perf_counter() - started

    model.add_listener(listener)
    try:
        model.start()
        for offset in range(0, len(audio), int(rate * 0.1)):
            model.add_audio(audio[offset:offset + int(rate * 0.1)], rate)
        before_stop = time.perf_counter()
        final = model.stop()
        stopped = time.perf_counter()
        text = " ".join(value for _, value in sorted(lines.items()) if value).strip()
        if not text and final:
            text = " ".join(line.text for line in final.lines if line.text).strip()
        return dict(transcript=text, first_partial_s=first_partial,
                    finalization_s=stopped - before_stop, recognition_s=stopped - started)
    finally:
        model.remove_listener(listener)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--fixtures", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    cases = {}
    for name in ("short", "long", "slow"):
        cases[name] = read_wav(args.fixtures / f"{name}.wav")
    silence = np.zeros(16000 * 3, dtype=np.float32)
    cases["silence"] = silence, 16000
    rng = np.random.default_rng(1407)
    short, rate = cases["short"]
    cases["noisy"] = np.clip(short + rng.normal(0, 0.02, len(short)), -1, 1).astype(np.float32), rate

    started = time.perf_counter()
    model = Transcriber(str(args.model), ModelArch.SMALL_STREAMING)
    load_s = time.perf_counter() - started
    peak_after_load = peak_working_set()
    rows = []
    try:
        for name, (audio, rate) in cases.items():
            for repeat in range(3):
                try:
                    trial = run_trial(model, audio, rate)
                    ref = normalize(REFERENCES[name])
                    got = normalize(trial["transcript"])
                    trial.update(name=name, repeat=repeat + 1, duration_s=len(audio) / rate,
                                 rtf=trial["recognition_s"] / (len(audio) / rate),
                                 peak_working_set_bytes=peak_working_set(),
                                 wer=None if not ref else distance(ref.split(), got.split()) / len(ref.split()),
                                 cer=None if not ref else distance(ref.replace(" ", ""), got.replace(" ", "")) / len(ref.replace(" ", "")),
                                 error=None)
                except Exception as error:
                    trial = dict(name=name, repeat=repeat + 1, error=str(error))
                rows.append(trial)
                print(json.dumps(trial), flush=True)
    finally:
        model.close()
    result = dict(runtime="moonshine-voice 0.1.6", architecture="SMALL_STREAMING", model_arch=4,
                  python=sys.version, machine=platform.processor(), platform=platform.platform(),
                  load_s=load_s, peak_after_load_bytes=peak_after_load,
                  peak_final_bytes=peak_working_set(), cases=rows)
    args.output.write_text(json.dumps(result, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
