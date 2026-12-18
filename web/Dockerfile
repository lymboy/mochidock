FROM node:24-bookworm-slim AS build
WORKDIR /ui
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.30
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /ui/dist/ /usr/share/nginx/html/
USER 101:101
EXPOSE 8080
ENTRYPOINT ["nginx","-g","daemon off;"]
