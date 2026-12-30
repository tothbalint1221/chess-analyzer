"""Converts the official Maia-3 5M checkpoint to the ONNX file the app loads. Run once, not part of the app.

    python export_maia.py <maia3 source folder> <maia3-5m.pt> <output.onnx>

Needs torch, onnx and the code of https://github.com/CSSLab/maia3 (AGPL-3.0). The weights come from
https://huggingface.co/UofTCSSLab/Maia3-5M. Unlike the public ONNX conversions of this size, the file takes the
last eight positions, which changes the estimate noticeably.
"""
import sys

import torch

INPUTS = ["tokens", "elo_self", "elo_oppo"]


class PlainRMSNorm(torch.nn.Module):
    """RMSNorm from basic operations, as ONNX opset 17 has no operator for it."""

    def __init__(self, original: torch.nn.RMSNorm) -> None:
        super().__init__()
        self.weight = original.weight
        self.eps = original.eps if original.eps is not None else torch.finfo(torch.float32).eps

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps)
        return x if self.weight is None else x * self.weight


class Policy(torch.nn.Module):
    """Only the move scores: the app does not use the predicted result of the game."""

    def __init__(self, model: torch.nn.Module) -> None:
        super().__init__()
        self.model = model

    def forward(self, tokens: torch.Tensor, elo_self: torch.Tensor, elo_oppo: torch.Tensor) -> torch.Tensor:
        return self.model(tokens, elo_self, elo_oppo)[0]


def replace_norms(module: torch.nn.Module) -> None:
    for name, child in module.named_children():
        if isinstance(child, torch.nn.RMSNorm):
            setattr(module, name, PlainRMSNorm(child))
        else:
            replace_norms(child)


def main(source: str, checkpoint: str, output: str) -> None:
    sys.path.insert(0, source)
    from maia3 import uci

    config = uci.parse_args(["--model", "maia3-5m", "--checkpoint-path", checkpoint, "--device", "cpu", "--no-use-amp"])
    model = uci.load_model(config)
    replace_norms(model)
    example = (torch.zeros(2, 64, 12 * config.history), torch.tensor([1500.0, 1600.0]), torch.tensor([1500.0, 1400.0]))
    torch.onnx.export(
        Policy(model).eval(), example, output, input_names=INPUTS, output_names=["policy"],
        dynamic_axes={name: {0: "batch"} for name in [*INPUTS, "policy"]}, opset_version=17, dynamo=False,
    )


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
