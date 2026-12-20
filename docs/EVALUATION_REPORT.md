# Classification evaluation report (R2)

Method: Multinomial Naive Bayes on word + character 2-4-gram features (src/lib/text-classifier.js)
Labelled items: 320 (train 256, held-out 20% = 64)

## Required checks

| Check | Target | Result | Pass |
| --- | --- | --- | --- |
| Labelled items committed | >= 300 | 320 | yes |
| Category macro-F1 (held-out) | >= 0.75 | 1.000 | yes |
| Severity accuracy (held-out) | >= 80% | 100.0% | yes |
| Code-mixed reported separately | yes | n=24, macro-F1 1.000, severity 100.0% | yes |
| Classify 1,000 items | < 60 s | 521 ms (category + severity) | yes |

## Per language (held-out)

| Language | n | Category acc. | Severity acc. |
| --- | ---: | ---: | ---: |
| English | 16 | 100.0% | 100.0% |
| Telugu | 12 | 100.0% | 100.0% |
| Hindi | 12 | 100.0% | 100.0% |
| Mixed | 24 | 100.0% | 100.0% |

## Unseen hand-written stress test

29 new sentences with different wording from the templates (12 code-mixed). Category accuracy 82.8%, macro-F1 0.836, severity accuracy 62.1%, code-mixed category accuracy 83.3%.

**Honest caveat:** the 320-item set is built from templates (varying only store and time of day), so the held-out score is optimistic. The hand-written set is the more realistic number. Replace or extend the data with team-written items before the demo.

## Per-category scores (held-out)

| Category | Precision | Recall | F1 | Support |
| --- | ---: | ---: | ---: | ---: |
| Billing and Payment | 1.00 | 1.00 | 1.00 | 10 |
| Delivery Issues | 1.00 | 1.00 | 1.00 | 5 |
| Digital Application Issues | 1.00 | 1.00 | 1.00 | 5 |
| Positive Feedback | 1.00 | 1.00 | 1.00 | 5 |
| Pricing Issues | 1.00 | 1.00 | 1.00 | 6 |
| Product Availability | 1.00 | 1.00 | 1.00 | 10 |
| Product Quality | 1.00 | 1.00 | 1.00 | 6 |
| Return and Refund | 1.00 | 1.00 | 1.00 | 5 |
| Staff Behaviour | 1.00 | 1.00 | 1.00 | 6 |
| Store Cleanliness | 1.00 | 1.00 | 1.00 | 6 |

## Confusion matrix (rows = true, columns = predicted)

| true \ pred | C1 | C2 | C3 | C4 | C5 | C6 | C7 | C8 | C9 | C10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| C1 Billing and Payment | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| C2 Delivery Issues | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| C3 Digital Application Issues | 0 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| C4 Positive Feedback | 0 | 0 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| C5 Pricing Issues | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 0 | 0 | 0 |
| C6 Product Availability | 0 | 0 | 0 | 0 | 0 | 10 | 0 | 0 | 0 | 0 |
| C7 Product Quality | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 0 |
| C8 Return and Refund | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5 | 0 | 0 |
| C9 Staff Behaviour | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 0 |
| C10 Store Cleanliness | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6 |
