FROM golang:1.27-alpine AS build
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/*.go backend/schema.sql ./
COPY backend/certs ./certs
COPY backend/internal ./internal
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /server .
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /server /server
ENV GO_LISTEN_ADDR=0.0.0.0:8081
ENV GO_ENV=production
EXPOSE 8081
ENTRYPOINT ["/server"]
