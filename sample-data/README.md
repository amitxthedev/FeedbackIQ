# Sample data

`feedback-sample.csv` is a **synthetic** 20-row feedback export used to exercise
the CSV import pipeline. None of the rows describe real people, customers, or
events. The author names, email addresses, ratings and dates are fabricated.

Use it to try **Import History → Upload a file** in the running application.
The backend detects columns by header name (`text`, `author`, `email`, `rating`,
`date`, `external_id`), validates each row, and reports how many rows were
imported, skipped as duplicates, or rejected.

> Do not present this file, or any data derived from it, as real customer
> feedback in reports, demos or academic submissions. It exists only so the
> import feature can be verified without private data.
