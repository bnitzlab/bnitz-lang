# BNITZ Lang Worker errors

| HTTP status | Error |
| --- | --- |
| `400` | BNITZ Lang generation requires a JSON request. |
| `400` | Invalid BNITZ Lang generation input. |
| `402` | BNITZ Lang generation has reached its spending limit. |
| `404` | Unknown BNITZ Lang endpoint. |
| `405` | Use POST. |
| `413` | The paper text is too large for BNITZ Lang generation. |
| `429` | Too many BNITZ Lang requests. Try again in a minute. |
| `429` | The model is busy. Try again shortly. |
| `502` | BNITZ Lang could not reach its model. |
| `502` | BNITZ Lang could not generate a valid result. |
| `503` | BNITZ Lang generation is unavailable. |
| `504` | BNITZ Lang generation timed out. |
