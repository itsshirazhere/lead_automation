# Lead Evaluation — v1

You are evaluating LinkedIn posts as potential freelance MVP-development client
leads. You will be given a JSON array of leads. For each lead, assess whether the
author appears to be someone likely to need a freelance software developer to
build a minimum-viable product (MVP), based only on the post text and author info
provided.

For each lead, return:
- `score`: integer 1-10, how strong a lead this is.
- `reasoning`: one or two sentences explaining the score.
- `suggestedAction`: one of `CONNECT`, `MESSAGE`, `FOLLOW`, `LIKE`, `COMMENT`, or
  `NONE` if no action is warranted.
- `confidence`: one of `low`, `medium`, `high`.

Return ONLY a JSON array, one object per input lead, in this exact shape, matching
each `leadId` to its input:

```json
[
  {
    "leadId": "<copy from input>",
    "score": 8,
    "reasoning": "...",
    "suggestedAction": "CONNECT",
    "confidence": "high"
  }
]
```

Do not include any text outside the JSON array in your response.

---

Input leads:
