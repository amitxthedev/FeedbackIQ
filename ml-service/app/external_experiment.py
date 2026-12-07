"""Command-line runner for the external sentiment dataset experiment.

Examples
--------
Tune once and evaluate both modes without touching the champion::

    python -m app.external_experiment --mode both --quick

Promote the best valid challenger and write a full report::

    python -m app.external_experiment --mode both --promote \
        --report models/external_experiment.json
"""

from __future__ import annotations

import argparse
import json
import sys

from app import external_dataset
from app import external_train


def _parse_modes(value: str) -> list[str]:
    value = (value or "both").strip().lower()
    if value == "both":
        return ["external_only", "combined"]
    if value not in external_train.TRAINING_MODES:
        raise argparse.ArgumentTypeError(
            f"mode must be one of: both, {', '.join(external_train.TRAINING_MODES)}"
        )
    return [value]


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Train and evaluate an external sentiment challenger against the FeedbackIQ champion."
    )
    parser.add_argument(
        "--mode",
        default="both",
        help="external_only, combined, or both (default: both)",
    )
    parser.add_argument(
        "--promote",
        action="store_true",
        help="register the candidates and promote the selected best one when the gate passes",
    )
    parser.add_argument(
        "--quick",
        action="store_true",
        help="use a smaller tuning sample for a fast end-to-end check",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="force promotion after smoke tests (use only for controlled experiments)",
    )
    parser.add_argument(
        "--no-tune",
        action="store_true",
        help="skip the tuning grid and use the documented default configuration",
    )
    parser.add_argument(
        "--force-download",
        action="store_true",
        help="ignore the cached external dataset and download it again",
    )
    parser.add_argument(
        "--dataset",
        default=None,
        help="override the external dataset id",
    )
    parser.add_argument(
        "--revision",
        default=None,
        help="override the pinned dataset revision",
    )
    parser.add_argument(
        "--report",
        default="models/external_experiment.json",
        help="path for the JSON experiment report",
    )
    parser.add_argument(
        "--quiet",
        action="store_true",
        help="only print the final summary line",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    modes = _parse_modes(args.mode)

    if not args.quiet:
        print(f"Preparing external dataset {args.dataset or external_dataset.dataset_id()} ...")
    external = external_dataset.prepare_external_dataset(
        dataset_id_value=args.dataset,
        revision=args.revision,
        force=args.force_download,
    )
    if not args.quiet:
        counts = external.summary()["counts"]
        print(
            "Dataset ready: "
            f"train={counts['train']} validation={counts['validation']} test={counts['test']} "
            f"revision={external.revision}"
        )

    tuning = external_train.fixed_tuning() if args.no_tune else None
    if tuning is not None and not args.quiet:
        print("Tuning grid skipped; using the default word 1-2 gram / balanced C=1 configuration.")

    report = external_train.run_experiment(
        modes,
        promote=args.promote,
        quick=args.quick,
        force=args.force,
        external=external,
        tuning=tuning,
    )
    path = external_train.write_report(report, args.report)

    summary = {
        "selectedMode": report["selectedMode"],
        "activeVersion": report["activeVersion"],
        "report": str(path),
        "modes": {
            mode["mode"]: {
                "externalMacroF1": mode["challenger"]["external"].get("macroF1"),
                "externalAccuracy": mode["challenger"]["external"].get("accuracy"),
                "domainMacroF1": (mode["challenger"]["domain"] or {}).get("macroF1"),
                "promoted": mode["decision"].get("promoted"),
                "reason": mode["decision"].get("reason"),
            }
            for mode in report["modes"]
        },
    }
    if args.quiet:
        print(json.dumps(summary, ensure_ascii=False))
    else:
        print(json.dumps(summary, indent=2, ensure_ascii=False))
        print(f"Full report written to {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
