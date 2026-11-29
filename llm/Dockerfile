FROM ghcr.io/ggml-org/llama.cpp:server

# Qwen3 0.6B Q4_K_M; checksum pins the exact public model used by this demo.
RUN mkdir -p /models \
    && curl --fail --location --retry 5 --retry-delay 2 \
       --output /models/qwen3-0.6b-q4_k_m.gguf \
       https://huggingface.co/bartowski/Qwen_Qwen3-0.6B-GGUF/resolve/main/Qwen_Qwen3-0.6B-Q4_K_M.gguf \
    && echo '9acfc1e001311f34b4252001b626f2e466d592a42065f66571bff3790d4e1b14  /models/qwen3-0.6b-q4_k_m.gguf' | sha256sum --check
