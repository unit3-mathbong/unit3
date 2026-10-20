FROM node:24-bookworm-slim AS build
WORKDIR /build
COPY round1 ./round1
COPY round2 ./round2
COPY round3 ./round3
COPY shared ./shared
RUN cd round1 && npm ci --include=optional && npm run build -- --base=/round1/
RUN cd round2 && npm ci --include=optional && npm run build
RUN cd round3 && npm ci --include=optional && npm run build -- --base=/round3/
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY shared /usr/share/nginx/html
COPY --from=build /build/round1/dist /usr/share/nginx/html/round1
COPY --from=build /build/round2/dist /usr/share/nginx/html/round2/dist
COPY --from=build /build/round2/index.html /usr/share/nginx/html/round2/index.html
COPY --from=build /build/round3/dist /usr/share/nginx/html/round3
COPY --from=build /build/round1/node_modules/galmuri/dist/Galmuri11.woff2 /usr/share/nginx/html/pixel.woff2
