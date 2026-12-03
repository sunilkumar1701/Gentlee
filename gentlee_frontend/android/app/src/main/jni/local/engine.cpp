#include <jni.h>
#include <atomic>
#include <chrono>
#include <memory>
#include <mutex>
#include <stdexcept>
#include <vector>
#include "chat.h"
#include "common.h"

namespace {
using Clock = std::chrono::steady_clock;
using Json = common_json;
std::mutex engine_mutex;
std::atomic<jlong> cancelled{0};
std::unique_ptr<llama_model, decltype(&llama_model_free)> model(nullptr, llama_model_free);
std::unique_ptr<llama_context, decltype(&llama_free)> context(nullptr, llama_free);
std::string loaded_path;
std::string cached_chat;
std::vector<llama_token> cached_prompt;
int cached_threads = 0;
int cached_context_size = 0;
void clear_context() {
    context.reset();
    cached_chat.clear();
    cached_prompt.clear();
    cached_threads = 0;
    cached_context_size = 0;
}

struct Turn {
    jlong id;
    Clock::time_point start = Clock::now();
    Clock::time_point last_progress = start;
    bool generated = false;
    bool progress_timeout = false;
    const char * phase = "request";
    int generated_tokens = 0;
    bool expired() const {
        const auto now = Clock::now();
        if (!progress_timeout) return now - start >= std::chrono::seconds(90);
        return now - start >= std::chrono::seconds(180) ||
            (generated && now - last_progress >= std::chrono::seconds(30)) ||
            (!generated && now - start >= std::chrono::seconds(90));
    }
    bool stopped() const { return cancelled.load() == id || expired(); }
    long elapsed() const {
        return std::chrono::duration_cast<std::chrono::milliseconds>(Clock::now() - start).count();
    }
};
bool abort_decode(void *data) { return static_cast<Turn *>(data)->stopped(); }
bool continue_loading(float, void *data) { return !abort_decode(data); }

jbyteArray bytes(JNIEnv *env, const std::string &s) {
    auto out = env->NewByteArray(static_cast<jsize>(s.size()));
    if (out) env->SetByteArrayRegion(out, 0, s.size(), reinterpret_cast<const jbyte *>(s.data()));
    return out;
}

// Suppress upstream per-message diagnostics, which can include prompts or template contents.
void quiet_log(ggml_log_level, const char *, void *) {}

Json generate(JNIEnv *env, jobject self, const Json &request, Turn &turn) {
    turn.progress_timeout = request.value("progressTimeout", false);
    const auto path = request.at("path").get<std::string>();
    const auto chat_key = request.value("chatKey", std::string());
    const bool reuse_prompt = request.value("reusePrompt", false) && !chat_key.empty();
    const int threads = std::clamp(request.at("threads").get<int>(), 1, 4);
    const int limit = std::clamp(request.at("limit").get<int>(), 1, 384);
    static std::once_flag init;
    std::call_once(init, [] { llama_log_set(quiet_log, nullptr); llama_backend_init(); });
    long load_ms = 0;
    if (!model || loaded_path != path) {
        turn.phase = "model_load";
        clear_context();
        model.reset();
        loaded_path.clear();
        auto params = llama_model_default_params();
        params.n_gpu_layers = 0;
        params.progress_callback = continue_loading;
        params.progress_callback_user_data = &turn;
        model.reset(llama_model_load_from_file(path.c_str(), params));
        if (!model) throw std::runtime_error("MODEL_LOAD");
        loaded_path = path;
        load_ms = turn.elapsed();
    }
    const long context_start_ms = turn.elapsed();
    turn.phase = "context";
    if (!llama_model_chat_template(model.get(), nullptr)) throw std::runtime_error("MODEL_TEMPLATE");
    auto cp = llama_context_default_params();
    cp.n_ctx = std::clamp(request.value("context", 2048), 1024, 2048);
    cp.n_batch = 128;
    cp.n_ubatch = 64;
    cp.n_threads = cp.n_threads_batch = threads;
    cp.flash_attn_type = LLAMA_FLASH_ATTN_TYPE_DISABLED;
    cp.abort_callback = abort_decode;
    cp.abort_callback_data = &turn;
    const bool same_context = reuse_prompt && context && cached_chat == chat_key &&
        cached_threads == threads && cached_context_size == cp.n_ctx;
    if (!same_context) {
        clear_context();
        context.reset(llama_init_from_model(model.get(), cp));
    }
    if (!context) throw std::runtime_error("CONTEXT_LOAD");
    long context_ms = turn.elapsed() - context_start_ms;
    const auto *vocab = llama_model_get_vocab(model.get());
    turn.phase = "tokenize";
    auto templates = common_chat_templates_init(model.get(), "");
    common_chat_templates_inputs inputs;
    inputs.enable_thinking = false;
    // Keep Qwen's reasoning channel out of the user-visible response.
    inputs.reasoning_format = COMMON_REASONING_FORMAT_DEEPSEEK;
    inputs.chat_template_kwargs["enable_thinking"] = "false";
    inputs.messages = common_chat_msgs_parse_oaicompat(request.at("messages"));
    inputs.tools = common_chat_tools_parse_oaicompat(request.at("tools"));
    std::vector<llama_token> tokens;
    std::unique_ptr<common_chat_session> chat;
    while (true) {
        chat = std::make_unique<common_chat_session>(templates.get(), vocab, inputs);
        tokens.clear();
        for (const auto &part : chat->prompt().parts) {
            auto ids = common_tokenize(vocab, part.text, tokens.empty(), !part.is_input);
            tokens.insert(tokens.end(), ids.begin(), ids.end());
        }
        if (!tokens.empty() && tokens.size() + limit <= cp.n_ctx) break;
        if (inputs.messages.size() < 4) throw std::runtime_error("INPUT_TOO_LONG");
        inputs.messages.erase(inputs.messages.begin() + 1, inputs.messages.begin() + 3);
    }
    const long tokenize_ms = turn.elapsed() - context_start_ms - context_ms;
    size_t reused = 0;
    if (same_context && !cached_prompt.empty()) {
        while (reused < cached_prompt.size() && reused < tokens.size() &&
               cached_prompt[reused] == tokens[reused]) ++reused;
        // The final prompt token must be decoded again to refresh sampling logits.
        reused = std::min(reused, tokens.size() - 1);
        if (reused >= 16 && llama_memory_seq_pos_max(llama_get_memory(context.get()), 0) >=
                static_cast<llama_pos>(cached_prompt.size() - 1) &&
            llama_memory_seq_rm(llama_get_memory(context.get()), 0, static_cast<llama_pos>(reused), -1)) {
            // Retain only the exact matching prefix for this conversation.
        } else {
            reused = 0;
            clear_context();
            const long recreate_start_ms = turn.elapsed();
            context.reset(llama_init_from_model(model.get(), cp));
            if (!context) throw std::runtime_error("CONTEXT_LOAD");
            context_ms += turn.elapsed() - recreate_start_ms;
        }
    }
    const long prompt_start_ms = turn.elapsed();
    turn.phase = "prompt_eval";
    for (size_t i = reused; i < tokens.size() && !turn.stopped(); i += cp.n_batch) {
        const int count = static_cast<int>(std::min<size_t>(cp.n_batch, tokens.size() - i));
        if (llama_decode(context.get(), llama_batch_get_one(tokens.data()+i, count)) && !turn.stopped())
            throw std::runtime_error("DECODE_FAILED");
    }
    const long prompt_ms = turn.elapsed() - prompt_start_ms;
    std::unique_ptr<llama_sampler, decltype(&llama_sampler_free)> sampler(
        llama_sampler_chain_init(llama_sampler_chain_default_params()), llama_sampler_free);
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_penalties(llama_vocab_n_tokens(vocab), 64, 1.10f, 0, 0));
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_top_k(20));
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_top_p(0.8f, 1));
    const float temperature = std::clamp(request.value("temperature", 0.7f), 0.0f, 1.5f);
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_temp(temperature));
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_dist(LLAMA_DEFAULT_SEED));
    const auto callback = env->GetMethodID(env->GetObjectClass(self), "snapshot", "([B)V");
    if (!callback) throw std::runtime_error("BRIDGE_ERROR");
    int count = 0;
    long first_ms = -1, first_content_ms = -1, last_ms = -100;
    std::string finish = "length", previous;
    turn.phase = "first_token";
    while (count < limit && !turn.stopped()) {
        auto token = llama_sampler_sample(sampler.get(), context.get(), -1);
        if (llama_vocab_is_eog(vocab, token)) { finish = "stop"; break; }
        if (count++ == 0) first_ms = turn.elapsed();
        turn.phase = "generation";
        turn.generated_tokens = count;
        turn.generated = true;
        turn.last_progress = Clock::now();
        common_chat_input chunk;
        chunk.append(common_token_to_piece(vocab, token), token);
        const auto &msg = chat->feed(chunk);
        if (first_content_ms < 0 && !msg.content.empty()) first_content_ms = turn.elapsed();
        if (turn.elapsed() - last_ms >= 80 && previous != msg.content) {
            auto value = bytes(env, msg.content);
            if (!value) throw std::bad_alloc();
            env->CallVoidMethod(self, callback, value);
            env->DeleteLocalRef(value);
            if (env->ExceptionCheck()) throw std::runtime_error("BRIDGE_ERROR");
            previous = msg.content;
            last_ms = turn.elapsed();
        }
        if (llama_decode(context.get(), llama_batch_get_one(&token, 1)) && !turn.stopped())
            throw std::runtime_error("DECODE_FAILED");
    }
    if (turn.expired()) throw std::runtime_error("TIMEOUT");
    if (turn.stopped()) finish = "cancelled";
    const auto &msg = chat->finish();
    Json calls = Json::array();
    if (finish == "stop") {
        for (const auto &call : msg.tool_calls) calls.push_back({{"name",call.name},{"arguments",call.arguments}});
    }
    if (msg.content.empty() && calls.empty() && !turn.stopped()) throw std::runtime_error("EMPTY_REPLY");
    if (!turn.stopped() && reuse_prompt && (finish == "stop" || finish == "length")) {
        cached_chat = chat_key;
        cached_threads = threads;
        cached_context_size = cp.n_ctx;
        cached_prompt = tokens;
    } else clear_context();
    return {{"text",msg.content},{"calls",calls},{"finish",finish},{"promptTokens",tokens.size()},
        {"reusedPromptTokens",reused},{"evaluatedPromptTokens",tokens.size() - reused},
        {"tokens",count},{"elapsedMs",turn.elapsed()},{"firstTokenMs",first_ms},
        {"firstContentMs",first_content_ms},{"loadMs",load_ms},
        {"contextMs",context_ms},{"tokenizeMs",tokenize_ms},{"promptEvalMs",prompt_ms}};
}
}

extern "C" JNIEXPORT jbyteArray JNICALL
Java_com_gentlee_local_LocalEngine_runNative(JNIEnv *env, jobject self, jlong id, jbyteArray input) {
    std::lock_guard<std::mutex> lock(engine_mutex);
    Turn turn{id};
    Json out;
    try {
        const auto size = env->GetArrayLength(input);
        if (size > 256 * 1024) throw std::runtime_error("INPUT_TOO_LONG");
        std::string payload(size, '\0');
        env->GetByteArrayRegion(input, 0, size, reinterpret_cast<jbyte *>(payload.data()));
        out = generate(env, self, Json::parse(payload), turn);
    } catch (const std::exception &e) {
        clear_context();
        if (env->ExceptionCheck()) return nullptr;
        std::string code = e.what();
        if (code.size() > 32 || code.find_first_not_of("ABCDEFGHIJKLMNOPQRSTUVWXYZ_") != std::string::npos)
            code = "ENGINE_ERROR";
        out = {{"error",turn.stopped() ? (turn.expired() ? "TIMEOUT" : "CANCELLED") : code},
            {"phase",turn.phase},{"elapsedMs",turn.elapsed()},{"generatedTokens",turn.generated_tokens}};
    }
    return bytes(env, out.dump_safe());
}

extern "C" JNIEXPORT void JNICALL Java_com_gentlee_local_LocalEngine_cancelNative(JNIEnv *, jobject, jlong id) {
    cancelled.store(id);
}
extern "C" JNIEXPORT void JNICALL Java_com_gentlee_local_LocalEngine_unloadNative(JNIEnv *, jobject) {
    std::lock_guard<std::mutex> lock(engine_mutex);
    clear_context();
    model.reset();
    loaded_path.clear();
}
