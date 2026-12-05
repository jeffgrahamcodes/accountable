"""Alembic runs the migrations on the connection accountable.migrate passes in,
inside that connection's transaction, so there's no alembic.ini and no URL here.

render_as_batch on SQLite lets later migrations change columns, which SQLite
can only do by copying the table."""

from accountable.schema import metadata
from alembic import context

connection = context.config.attributes["connection"]
context.configure(
    connection=connection,
    target_metadata=metadata,
    render_as_batch=connection.dialect.name == "sqlite",
)
with context.begin_transaction():
    context.run_migrations()
