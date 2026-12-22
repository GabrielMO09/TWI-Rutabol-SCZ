FROM composer:2 AS deps
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction --ignore-platform-reqs
COPY . .
RUN composer dump-autoload --no-dev --optimize --no-scripts

FROM php:8.4-apache
# Sin log de accesos: una URL mal usada podria llevar datos personales.
# zz-: se carga despues de security.conf, que si no pisa ServerTokens.
RUN docker-php-ext-install pdo_mysql && a2enmod rewrite \
 && sed -ri -e 's!/var/www/html!/var/www/html/public!g' -e '/CustomLog/d' /etc/apache2/sites-available/000-default.conf \
 && a2disconf other-vhosts-access-log \
 && printf '<Directory /var/www/html/public>\n AllowOverride All\n Require all granted\n</Directory>\nServerTokens Prod\nServerSignature Off\n' > /etc/apache2/conf-available/zz-api.conf \
 && a2enconf zz-api && echo 'expose_php=Off' > /usr/local/etc/php/conf.d/api.ini
COPY --from=deps /app /var/www/html
RUN php artisan package:discover && chown -R www-data:www-data storage bootstrap/cache
# Sin clave valida el contenedor no arranca.
CMD ["sh", "-c", "[ ${#API_KEY} -ge 16 ] || { echo 'Define API_KEY (16 caracteres o mas).'; exit 1; }; exec apache2-foreground"]
