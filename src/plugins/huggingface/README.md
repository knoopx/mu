# huggingface — compares Hugging Face models by licence, downloads, size and task

The plugin reads Hugging Face. `hf-search` searches models and returns the repo id,
downloads, likes, task, weight format, and upload date, in the order you asked for:
downloads, likes, trending, created, or modified. `hf-fetch` reads one model repo and
reports the task, the licence, the parameter count, the size of the weights, every
quantisation with its size, the files in the repo, the context length, the base model,
the datasets and papers it names, and whether the repo is gated.

Keep a search short: a family name and a format, for example `Qwen2.5-Coder GGUF`. Pass
the repo id, `owner/name`, or a pasted hub URL to `hf-fetch`, and the plugin takes the id
out of the URL. The plugin groups a GGUF repo's shard files into quantisation labels with
their sizes, sorted by size, so you can choose the file to download before you download
it.

The order in a search measures popularity, so downloads do not tell you that a model fits the
machine in front of you. Parameter count and file size are separate figures, and a 7B model is not
7 GB. The tool reports a gated repo as gated, with the place to accept the terms, so you can read
its licence and its sizes before you download it. The tool refuses a string that is not a valid repo
id, before it makes any request.

The plugin reads Hugging Face models, and it does not search datasets, Spaces, Ollama
tags, OpenRouter prices, or leaderboards. It does not read the prose of a model card,
because the record is metadata and the card is a page you can open with `web-fetch`. A
search states how many results came back, and the hub publishes no total. A record can be
a few hours old, so a quantisation uploaded in the last few hours may be missing.
