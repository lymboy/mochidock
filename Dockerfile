FROM golang:1.26-bookworm AS server
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go .
COPY internal/ internal/
RUN CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o /app/mochidock . && mkdir /app/data

FROM debian:bookworm-slim
COPY --from=server /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=server --chown=10001:10001 /app /app
WORKDIR /app
ENV LISTEN=:8080
USER 10001:10001
VOLUME ["/app/data"]
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=4s --start-period=5s CMD ["/app/mochidock","check"]
ENTRYPOINT ["/app/mochidock"]
