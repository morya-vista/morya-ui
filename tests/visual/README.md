# Visual regression fixtures

Tiny Vite app that mounts key morya-ui components for screenshot diffs.

## Commands

```bash
pnpm exec playwright install chromium   # once
pnpm test:visual:update                 # write baselines for this OS
pnpm test:visual                        # compare
```

Baselines live under `baselines/<platform>/` (`win32`, `linux`, `darwin`) because Chromium text rendering differs across OS. CI asserts **linux** baselines.

`pnpm test:visual` never creates a missing baseline; it fails during preflight instead. Only the explicit `pnpm test:visual:update` command writes PNGs.

To bootstrap Linux baselines, run the manual **Bootstrap visual baselines** GitHub Actions workflow. It uploads the `visual-baselines-linux` artifact without making the quality check pass. Review the images, place them under `tests/visual/baselines/linux/`, and commit them before enabling visual comparisons for the change.

## Cases

| File           | Coverage                                                 |
| -------------- | -------------------------------------------------------- |
| `button.png`   | Button types / danger / text / loading / disabled |
| `form.png`     | Input, Checkbox, Switch, Tag                             |
| `feedback.png` | Alert + Card                                             |
| `full.png`     | Entire fixture page                                      |
