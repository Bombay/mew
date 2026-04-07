import typer

app = typer.Typer(
    name="seogi",
    help="Seogi — AI-Native Wiki Framework",
)


@app.callback(invoke_without_command=True)
def main(
    ctx: typer.Context,
    version: bool = typer.Option(False, "--version", "-v", help="Show version"),
):
    if version:
        from seogi import __version__

        typer.echo(f"seogi {__version__}")
        raise typer.Exit()
    if ctx.invoked_subcommand is None:
        typer.echo(ctx.get_help())
