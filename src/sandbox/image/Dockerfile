FROM node:24-bookworm-slim AS node_runtime
FROM python:3.14-slim-bookworm

# Both runtimes are official Debian bookworm builds. Reuse Node's runtime
# libraries without installing a package manager or copying the application.
COPY --from=node_runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=node_runtime /usr/lib/*-linux-gnu/libstdc++.so.6* /usr/local/lib/
COPY --from=node_runtime /usr/lib/*-linux-gnu/libgcc_s.so.1 /usr/local/lib/
RUN ldconfig && python --version && node --version && mkdir -p /workspace /opt/agent-examples
COPY long_task.py interactive_task.py /opt/agent-examples/
ENV HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /workspace
USER 10001:10001
CMD ["sleep", "1800"]
