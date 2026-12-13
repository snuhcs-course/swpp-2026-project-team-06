# Producer application timestamps

Producer application responses normalize submittedAt and optional decidedAt to UTC (Z). Submission, reload, reapplication and the admin list preserve the same instant and representation. An undecided application keeps a null decision timestamp. This response-only conversion changes no persisted timestamp, application field, permission or workflow. It follows the existing ISO 8601 and UTC contract (FEAT-01 AC-01-3/7, N-03).
