# Bibliotecas vendorizadas

Baixadas do registro do npm por `ferramentas/vendorizar.js`, com a integridade (sha512) conferida contra o registro.
O app não carrega nenhuma biblioteca de CDN: tudo sai desta pasta, do mesmo endereço do site (AIS-FC-06).

| Pacote | Versão | Licença | Arquivo | SHA-256 / integridade |
|---|---|---|---|---|
| pdfjs-dist | 4.10.38 | Apache-2.0 | `vendor/pdfjs/pdf.min.mjs` | `44ec6f011027ee77791386b66c14876a5fc29e20bf0433c07c6726fff7212b72` |
| pdfjs-dist | 4.10.38 | Apache-2.0 | `vendor/pdfjs/pdf.worker.min.mjs` | `bd88805178a26c729db8c0107a5b630cb900ec070f4d8c7529a3e45530afd41d` |
| pdfjs-dist | 4.10.38 | Apache-2.0 | `vendor/pdfjs/LICENSE` | `0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594` |
| pdfjs-dist | 4.10.38 | integridade npm | `https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-4.10.38.tgz` | `sha512-/Y3fcFrXEAsMjJXeL9J8+ZG9U01LbuWaYypvDW2ycW1jL269L3js3DVBjDJ0Up9Np1uqDXsDrRihHANhZOlwdQ==` |
| chart.js | 4.4.1 | MIT | `vendor/chartjs/chart.umd.js` | `74401d738dd3e03ee5dfb3b6841210fe2c4ead8a960c4011ca4ba0b78a9fd8f3` |
| chart.js | 4.4.1 | MIT | `vendor/chartjs/LICENSE.md` | `5a0877ad6d818529be4f33009d0942cdf7e2ed7656156f4aba7308459a546030` |
| chart.js | 4.4.1 | integridade npm | `https://registry.npmjs.org/chart.js/-/chart.js-4.4.1.tgz` | `sha512-C74QN1bxwV1v2PEujhmKjOZ7iUM4w6BWs23Md/6aOZZSlwMzeCIDGuZay++rBgChYru7/+QFeoQW0fQoP534Dg==` |
| tesseract.js | 5.1.1 | Apache-2.0 | `vendor/tesseract/tesseract.min.js` | `a8e29918d098b2b06e1012bdaeffb4aec0445c5d5654709023e0bd1f442a80e8` |
| tesseract.js | 5.1.1 | Apache-2.0 | `vendor/tesseract/worker.min.js` | `aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc` |
| tesseract.js | 5.1.1 | Apache-2.0 | `vendor/tesseract/LICENSE.md` | `b40930bbcf80744c86c46a12bc9da056641d722716c378f5659b9e555ef833e1` |
| tesseract.js | 5.1.1 | integridade npm | `https://registry.npmjs.org/tesseract.js/-/tesseract.js-5.1.1.tgz` | `sha512-lzVl/Ar3P3zhpUT31NjqeCo1f+D5+YfpZ5J62eo2S14QNVOmHBTtbchHm/YAbOOOzCegFnKf4B3Qih9LuldcYQ==` |
| tesseract.js-core | 5.1.1 | Apache-2.0 | `vendor/tesseract-core/tesseract-core-simd-lstm.wasm.js` | `ce20eda9533cbed1e6c2b4276fbae1e0adc61b6754b5513084be601787b457cf` |
| tesseract.js-core | 5.1.1 | Apache-2.0 | `vendor/tesseract-core/tesseract-core-lstm.wasm.js` | `8f04aa0cc81e7bde33f80e92fa01a7a665f0b4884d098acf5de9c7104a11dfaa` |
| tesseract.js-core | 5.1.1 | Apache-2.0 | `vendor/tesseract-core/LICENSE` | `c6596eb7be8581c18be736c846fb9173b69eccf6ef94c5135893ec56bd92ba08` |
| tesseract.js-core | 5.1.1 | integridade npm | `https://registry.npmjs.org/tesseract.js-core/-/tesseract.js-core-5.1.1.tgz` | `sha512-KX3bYSU5iGcO1XJa+QGPbi+Zjo2qq6eBhNjSGR5E5q0JtzkoipJKOUQD7ph8kFyteCEfEQ0maWLu8MCXtvX5uQ==` |
| @tesseract.js-data/por | 1.0.0 | MIT (pacote) / Apache-2.0 (tessdata) | `vendor/tessdata/por.traineddata.gz` | `dacebc1386ddaaf8389f81094236cca0d690897cde693d48cbdaa881c86e2b4c` |
| @tesseract.js-data/por | 1.0.0 | MIT (pacote) / Apache-2.0 (tessdata) | `vendor/tessdata/LICENCA.txt` | `9ae7b33c65a8ef40da8c78169c286d8b5181e92af847420cc25ea13a3a4c739e` |
| @tesseract.js-data/por | 1.0.0 | integridade npm | `https://registry.npmjs.org/@tesseract.js-data/por/-/por-1.0.0.tgz` | `sha512-sQ7GqYUgKaMmV0vNujYoXLlXUp2e5RGGkJxQ3L59kUOaupIugLJeb1dqhrfgyb71XQw7ltdSuXdQIoaoS/rpsQ==` |

PDF.js 4.10.38 inclui a correção do CVE-2024-4367 (GHSA-wgrm-67xf-hhpq, corrigido em 4.2.67) e é chamado com `isEvalSupported: false` (AIS-FC-01).
Usa-se o build `legacy` do PDF.js para manter compatibilidade com Safari/iOS mais antigos.
