import csv
from collections import Counter
from collections.abc import Iterator, Sequence
from io import TextIOWrapper
from typing import BinaryIO

import numpy as np
import pandas as pd

MAX_CSV_BYTES = 25 * 1024 * 1024
MAX_ROWS = 50_000
BATCH_SIZE = 2_000
MISSING_OR_INFINITE = {
    "", "nan", "+nan", "-nan", "na", "n/a", "null", "none", "<na>",
    "#na", "#n/a", "#n/a n/a", "-1.#ind", "-1.#qnan", "1.#ind", "1.#qnan",
    "inf", "+inf", "-inf", "infinity", "+infinity", "-infinity",
}


class InvalidCSV(ValueError):
    def __init__(self, message: str, *, missing_features: list[str] | None = None):
        super().__init__(message)
        self.missing_features = missing_features or []


def read_header(upload: BinaryIO) -> list[str]:
    text = TextIOWrapper(upload, encoding="utf-8-sig", newline="")
    try:
        return next(csv.reader(text, strict=True), [])
    finally:
        text.detach()
        upload.seek(0)


def read_batches(
    upload: BinaryIO, features: Sequence[str]
) -> Iterator[tuple[np.ndarray, np.ndarray, int]]:
    """Yield source row numbers, ordered model inputs, and skipped counts."""
    try:
        header = [name.strip() for name in read_header(upload)]
        if not header:
            raise InvalidCSV("The CSV is empty or does not start with a header row.")
        duplicates = [name for name, count in Counter(header).items() if count > 1]
        if duplicates:
            raise InvalidCSV(f"Duplicate CSV column after trimming whitespace: {duplicates[0]!r}.")
        if any(not name or "\x00" in name for name in header):
            raise InvalidCSV("Every CSV column must have a valid, non-empty name.")
        required = [name.strip() for name in features]
        missing = [name for name, column in zip(features, required, strict=True) if column not in header]
        if missing:
            raise InvalidCSV(
                f"The CSV is missing {len(missing)} required feature column(s).",
                missing_features=missing,
            )

        row_count = 0
        with pd.read_csv(
            upload,
            encoding="utf-8-sig",
            engine="python",
            dtype=str,
            keep_default_na=False,
            chunksize=BATCH_SIZE,
        ) as reader:
            for chunk in reader:
                if not isinstance(chunk.index, pd.RangeIndex):
                    raise InvalidCSV("A CSV record has more fields than the header.")
                if row_count + len(chunk) > MAX_ROWS:
                    raise InvalidCSV(f"The CSV exceeds the limit of {MAX_ROWS:,} data records.")
                if chunk.empty:
                    continue
                short_rows = chunk.isna().any(axis=1).to_numpy()
                if short_rows.any():
                    row = row_count + int(short_rows.argmax()) + 1
                    raise InvalidCSV(f"Data row {row:,} has fewer fields than the CSV header.")

                chunk.columns = header
                # Only model features participate in numeric conversion and cleaning.
                feature_data = chunk.loc[:, required]
                values = feature_data.apply(pd.to_numeric, errors="coerce").to_numpy(dtype=np.float64)
                for row, column in np.argwhere(np.isnan(values)):
                    if feature_data.iat[row, column].strip().casefold() not in MISSING_OR_INFINITE:
                        raise InvalidCSV(
                            f"Data row {row_count + row + 1:,}, column {features[column]!r} "
                            "contains a non-numeric value or a number outside the supported range."
                        )

                # Training treated infinity as missing and dropped incomplete rows.
                valid = np.isfinite(values).all(axis=1)
                row_numbers = row_count + 1 + np.flatnonzero(valid)
                yield row_numbers, values[valid], len(chunk) - len(row_numbers)
                row_count += len(chunk)

        if not row_count:
            raise InvalidCSV("The CSV has headers but no data records.")
    except UnicodeError as error:
        raise InvalidCSV("The CSV must be UTF-8 encoded.") from error
    except (csv.Error, pd.errors.ParserError, pd.errors.EmptyDataError) as error:
        raise InvalidCSV("The CSV is malformed. Check its quoting and field counts.") from error
