"""Small sequential, Victus-local Ollama benchmark. No extra Python packages."""

import ctypes
import json
import os
from pathlib import Path
import statistics
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request


HOST = "http://127.0.0.1:11434"
TAG = "gentlee-qwen3.5:2b-q4_k_m"
PROMPT = "Reply with exactly the word READY."
RESULT = Path(__file__).with_name("phase2-benchmark-results.json")
OLLAMA = Path(__file__).resolve().parents[1] / "runtime" / "ollama" / "ollama.exe"


def api(path, payload=None, timeout=90):
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(HOST + path, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response)


def memory():
    class MEMORYSTATUSEX(ctypes.Structure):
        _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]

    state = MEMORYSTATUSEX()
    state.dwLength = ctypes.sizeof(state)
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(state)):
        return None
    return {"ram_total_bytes": state.ullTotalPhys, "ram_available_bytes": state.ullAvailPhys}


def gpu():
    executable = Path(os.environ.get("WINDIR", r"C:\Windows")) / "System32" / "nvidia-smi.exe"
    try:
        result = subprocess.run([str(executable), "--query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu",
                                 "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=5, check=True)
        values = [int(part.strip()) for part in result.stdout.strip().splitlines()[0].split(",")]
        return dict(zip(("gpu_util_pct", "vram_used_mib", "vram_total_mib", "gpu_temp_c"), values))
    except (OSError, ValueError, subprocess.SubprocessError, IndexError):
        return None


def process_resources():
    class FILETIME(ctypes.Structure):
        _fields_ = [("low", ctypes.c_ulong), ("high", ctypes.c_ulong)]

        def seconds(self):
            return ((self.high << 32) | self.low) / 10_000_000

    class COUNTERS(ctypes.Structure):
        _fields_ = [("cb", ctypes.c_ulong), ("page_fault_count", ctypes.c_ulong),
                    ("peak_working_set_size", ctypes.c_size_t), ("working_set_size", ctypes.c_size_t),
                    ("quota_peak_paged_pool_usage", ctypes.c_size_t), ("quota_paged_pool_usage", ctypes.c_size_t),
                    ("quota_peak_nonpaged_pool_usage", ctypes.c_size_t), ("quota_nonpaged_pool_usage", ctypes.c_size_t),
                    ("pagefile_usage", ctypes.c_size_t), ("peak_pagefile_usage", ctypes.c_size_t)]

    kernel = ctypes.windll.kernel32
    psapi = ctypes.windll.psapi
    kernel.OpenProcess.restype = ctypes.c_void_p
    kernel.OpenProcess.argtypes = [ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong]
    kernel.CloseHandle.argtypes = [ctypes.c_void_p]
    kernel.QueryFullProcessImageNameW.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_ulong)]
    kernel.GetProcessTimes.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p]
    psapi.GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_ulong]
    pids = (ctypes.c_ulong * 4096)()
    count_bytes = ctypes.c_ulong()
    if not psapi.EnumProcesses(ctypes.byref(pids), ctypes.sizeof(pids), ctypes.byref(count_bytes)):
        return None
    rows = []
    for pid in list(pids)[:count_bytes.value // ctypes.sizeof(ctypes.c_ulong)]:
        handle = kernel.OpenProcess(0x1000 | 0x0010, False, pid)
        if not handle:
            continue
        try:
            path = ctypes.create_unicode_buffer(1024)
            length = ctypes.c_ulong(len(path))
            if not kernel.QueryFullProcessImageNameW(handle, 0, path, ctypes.byref(length)):
                continue
            if not Path(path.value).name.lower().startswith(("ollama", "llama-server")):
                continue
            creation, exit_time, user, system = FILETIME(), FILETIME(), FILETIME(), FILETIME()
            counters = COUNTERS()
            counters.cb = ctypes.sizeof(counters)
            if not kernel.GetProcessTimes(handle, ctypes.byref(creation), ctypes.byref(exit_time), ctypes.byref(system), ctypes.byref(user)):
                continue
            if not psapi.GetProcessMemoryInfo(handle, ctypes.byref(counters), counters.cb):
                continue
            rows.append({"pid": pid, "name": Path(path.value).name,
                         "cpu_total_s": user.seconds() + system.seconds(),
                         "working_set_bytes": counters.working_set_size,
                         "peak_working_set_bytes": counters.peak_working_set_size})
        finally:
            kernel.CloseHandle(handle)
    return rows


def system_cpu_times():
    class FILETIME(ctypes.Structure):
        _fields_ = [("low", ctypes.c_ulong), ("high", ctypes.c_ulong)]

        def ticks(self):
            return (self.high << 32) | self.low

    idle, kernel, user = FILETIME(), FILETIME(), FILETIME()
    if not ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kernel), ctypes.byref(user)):
        return None
    return idle.ticks(), kernel.ticks(), user.ticks()


def observe(stop, output):
    previous_cpu = None
    previous_process = None
    previous_at = None
    while not stop.is_set():
        now = time.perf_counter()
        cpu = system_cpu_times()
        processes = process_resources()
        total_pct = None
        process_pct = None
        if cpu and previous_cpu:
            total = (cpu[1] + cpu[2]) - (previous_cpu[1] + previous_cpu[2])
            idle = cpu[0] - previous_cpu[0]
            total_pct = 100 * (total - idle) / total if total > 0 else None
        if processes is not None and previous_process is not None and previous_at is not None:
            current = sum(item["cpu_total_s"] for item in processes)
            process_pct = 100 * (current - previous_process) / (now - previous_at) / (os.cpu_count() or 1)
        output.append({"at_s": time.time(), "memory": memory(), "gpu": gpu(), "system_cpu_pct": total_pct,
                       "ollama_process_cpu_pct": process_pct, "ollama_processes": processes})
        previous_cpu = cpu
        previous_process = sum(item["cpu_total_s"] for item in processes) if processes is not None else None
        previous_at = now
        stop.wait(1)


def chat(label, messages, keep_alive="1m", predict=128):
    if memory() and memory()["ram_available_bytes"] < 1_200_000_000:
        raise RuntimeError("Available RAM below the 1.2 GB preflight limit")
    payload = {"model": TAG, "messages": messages, "stream": False, "think": False,
               "keep_alive": keep_alive, "options": {"num_ctx": 2048, "num_predict": predict, "temperature": 0}}
    samples = []
    stop = threading.Event()
    monitor = threading.Thread(target=observe, args=(stop, samples), daemon=True)
    monitor.start()
    started = time.perf_counter()
    try:
        response = api("/api/chat", payload, timeout=120)
    finally:
        stop.set()
        monitor.join(timeout=6)
    elapsed = time.perf_counter() - started
    content = response.get("message", {}).get("content", "")
    result = {"label": label, "request": payload, "response": response, "wall_s": elapsed,
              "complete_answer": bool(response.get("done") and content.strip()), "samples": samples}
    for prefix, count_key, duration_key in (("prompt", "prompt_eval_count", "prompt_eval_duration"),
                                            ("generation", "eval_count", "eval_duration")):
        duration = response.get(duration_key, 0) / 1e9
        result[prefix + "_tokens_per_s"] = response.get(count_key, 0) / duration if duration > 0 else None
    return result


def stream_chat():
    payload = {"model": TAG, "messages": [{"role": "user", "content": "Say hello in one sentence."}],
               "stream": True, "think": False, "keep_alive": "1m",
               "options": {"num_ctx": 2048, "num_predict": 128, "temperature": 0}}
    request = urllib.request.Request(HOST + "/api/chat", data=json.dumps(payload).encode(),
                                     headers={"Content-Type": "application/json"})
    started = time.perf_counter()
    first_content = None
    content = []
    terminal = None
    with urllib.request.urlopen(request, timeout=90) as response:
        for line in response:
            item = json.loads(line)
            chunk = item.get("message", {}).get("content", "")
            if chunk:
                if first_content is None:
                    first_content = time.perf_counter() - started
                content.append(chunk)
            if item.get("done"):
                terminal = item
                break
    return {"request": payload, "first_final_content_s": first_content,
            "content": "".join(content), "terminal": terminal, "wall_s": time.perf_counter() - started}


def unload():
    result = subprocess.run([str(OLLAMA), "stop", TAG], capture_output=True, text=True, timeout=20)
    if result.returncode:
        raise RuntimeError("Ollama stop failed: " + result.stderr.strip())
    time.sleep(1)
    return api("/api/ps")


def main():
    if not OLLAMA.is_file():
        raise RuntimeError("Ollama executable missing")
    tags = api("/api/tags")
    if TAG not in [item.get("name") for item in tags.get("models", [])]:
        raise RuntimeError("Local tag absent; refusing a request that might pull a model")
    initial_unload = unload()
    if initial_unload.get("models"):
        raise RuntimeError("Model still loaded before baseline sample")
    result = {"host": os.environ.get("COMPUTERNAME"), "model": TAG, "ollama_version": api("/api/version"),
              "baseline": {"memory": memory(), "gpu": gpu()}, "runs": [], "errors": []}
    try:
        for index in range(3):
            unloaded = unload()
            if unloaded.get("models"):
                raise RuntimeError("Model still loaded before cold run")
            result["runs"].append(chat(f"cold-{index + 1}", [{"role": "user", "content": PROMPT}]))
            result["runs"].append(chat(f"warm-{index + 1}", [{"role": "user", "content": PROMPT}]))
        cases = [
            ("greeting", "Reply with a short greeting."),
            ("one-word", "Output only the word BLUE."),
            ("arithmetic", "What is 17 + 26? Answer with the number only."),
            ("discount-tax", "A price is 1000 INR. Apply a 15% discount, then 10% tax. What is the final INR amount?"),
            ("ordering", "Mira is older than Dev. Dev is older than Ali. Who is youngest?"),
            ("explanation", "Explain a local AI model in two short sentences."),
            ("plan-text", "Give a three-step written plan to organize a desk. Do not perform actions."),
        ]
        for label, prompt in cases:
            result["runs"].append(chat(label, [{"role": "user", "content": prompt}], predict=192))
        result["runs"].append(chat("two-turn", [{"role": "user", "content": "Remember the word cedar."},
                                                     {"role": "assistant", "content": "I will remember cedar."},
                                                     {"role": "user", "content": "Which word did I give you?"}]))
        result["stream"] = stream_chat()
        result["loaded_models"] = api("/api/ps")
    except Exception as error:
        result["errors"].append(str(error))
    finally:
        try:
            result["after_unload"] = unload()
        except Exception as error:
            result["errors"].append("unload: " + str(error))
        result["final_memory"] = memory()
        result["final_gpu"] = gpu()
        groups = {}
        for condition in ("cold", "warm"):
            durations = [run["wall_s"] for run in result["runs"] if run["label"].startswith(condition + "-")]
            groups[condition] = {"count": len(durations), "median_wall_s": statistics.median(durations) if durations else None,
                                 "min_wall_s": min(durations) if durations else None,
                                 "max_wall_s": max(durations) if durations else None}
        result["summary"] = groups
        RESULT.write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
        print(json.dumps({"results_path": str(RESULT), "summary": groups, "errors": result["errors"],
                          "runs": len(result["runs"]), "stream_ttft_s": result.get("stream", {}).get("first_final_content_s")},
                         ensure_ascii=False))
    return 1 if result["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
